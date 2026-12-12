import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { loadConfig } from "./config";
import { isValidSince } from "./needs-you";

/**
 * What other people owe on a project: the partner, design, a developer.
 * The "what's open" skill saves the whole list each time it runs, beside
 * its markdown summary, so the project page can sort the items into steps.
 *
 * One file per project at `<vault>/Summaries/<project-slug>/waiting-on.json`.
 * Saving replaces the list. The one thing carried over is a step Katie set
 * by hand, matched on the item's text.
 */
export interface WaitingOnItem {
  id: string;
  /** What is owed, one sentence. */
  text: string;
  /** Who has it: a name, or a role such as "Partner" or "Design". */
  owner: string;
  /** Day it started waiting, YYYY-MM-DD. */
  since?: string;
  url?: string;
  /** Where the agent found it, e.g. "Zendesk 123". */
  source?: string;
  /** A Linear milestone name, or "" for "Everything else". */
  step?: string;
  step_by?: "agent" | "hand";
}

export interface WaitingOnList {
  generated_at: string;
  items: WaitingOnItem[];
}

export interface WaitingOnInput {
  text: string;
  owner: string;
  since?: string;
  url?: string;
  source?: string;
  step?: string;
}

async function filePath(slug: string): Promise<{ dir: string; path: string }> {
  const config = await loadConfig();
  const dir = join(config.paths.vault, "Summaries", slug);
  return { dir, path: join(dir, "waiting-on.json") };
}

function itemId(text: string): string {
  return `waiting:${createHash("sha1").update(text.toLowerCase()).digest("hex").slice(0, 10)}`;
}

export async function listWaitingOn(slug: string): Promise<WaitingOnList | null> {
  const { path } = await filePath(slug);
  const raw = await readFile(path, "utf8").catch(() => null);
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WaitingOnList>;
    if (!Array.isArray(parsed.items)) return null;
    return { generated_at: parsed.generated_at ?? new Date(0).toISOString(), items: parsed.items };
  } catch {
    return null;
  }
}

async function write(slug: string, list: WaitingOnList): Promise<void> {
  const { dir, path } = await filePath(slug);
  await mkdir(dir, { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(list, null, 2)}\n`, "utf8");
  await rename(tmp, path);
}

/** Problems with the input, one per line; empty when it can be saved. */
export function checkWaitingOnInput(items: unknown): string[] {
  if (!Array.isArray(items)) return ["items must be a list"];
  const problems: string[] = [];
  items.forEach((raw, i) => {
    const item = raw as Record<string, unknown>;
    if (typeof item?.text !== "string" || !item.text.trim()) problems.push(`item ${i + 1}: text is required`);
    if (typeof item?.owner !== "string" || !item.owner.trim()) problems.push(`item ${i + 1}: owner is required`);
    if (item?.since !== undefined && (typeof item.since !== "string" || !isValidSince(item.since))) {
      problems.push(`item ${i + 1}: since must be YYYY-MM-DD`);
    }
  });
  return problems;
}

/** Replace the project's list. A step Katie set by hand on the same item is kept. */
export async function saveWaitingOn(slug: string, input: WaitingOnInput[]): Promise<WaitingOnList> {
  const previous = new Map((await listWaitingOn(slug))?.items.map((i) => [i.id, i]) ?? []);
  const seen = new Set<string>();
  const items: WaitingOnItem[] = [];
  for (const raw of input) {
    const text = raw.text.trim();
    const id = itemId(text);
    if (seen.has(id)) continue;
    seen.add(id);
    const before = previous.get(id);
    const item: WaitingOnItem = {
      id,
      text,
      owner: raw.owner.trim(),
      since: raw.since,
      url: raw.url?.trim() || undefined,
      source: raw.source?.trim() || undefined,
    };
    if (before?.step_by === "hand") {
      item.step = before.step;
      item.step_by = "hand";
    } else if (typeof raw.step === "string") {
      item.step = raw.step.trim();
      item.step_by = "agent";
    }
    items.push(item);
  }
  const list = { generated_at: new Date().toISOString(), items };
  await write(slug, list);
  return list;
}

/** Put one item under a step by hand, "" for "Everything else", or null to forget the choice. */
export async function setWaitingOnStep(slug: string, id: string, step: string | null): Promise<boolean> {
  const list = await listWaitingOn(slug);
  const item = list?.items.find((i) => i.id === id);
  if (!list || !item) return false;
  if (step === null) {
    delete item.step;
    delete item.step_by;
  } else {
    item.step = step.trim();
    item.step_by = "hand";
  }
  await write(slug, list);
  return true;
}
