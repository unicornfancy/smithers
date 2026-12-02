import "server-only";

import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { parseMarkdown, serializeMarkdown } from "@smithers/vault";

import { loadConfig } from "./config";

/**
 * Agent-written summaries for a project ("what's open", Kosh results).
 * One file per kind at `<vault>/Summaries/<project-slug>/<kind>.md`;
 * saving a kind again replaces it. They live outside `Projects/` so the
 * project scanner never mistakes one for a project.
 */
export interface ProjectSummary {
  kind: string;
  title: string;
  /** ISO timestamp of when the agent produced it. */
  generated_at: string;
  /** What it was built from, e.g. "GitHub issues", "Zendesk 9800261". */
  sources: string[];
  body: string;
}

const KIND_RE = /^[a-z0-9][a-z0-9-]*$/;

export function isValidSummaryKind(kind: string): boolean {
  return KIND_RE.test(kind);
}

async function summariesDir(slug: string): Promise<string> {
  const config = await loadConfig();
  return join(config.paths.vault, "Summaries", slug);
}

export async function listProjectSummaries(slug: string): Promise<ProjectSummary[]> {
  const dir = await summariesDir(slug);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: ProjectSummary[] = [];
  for (const name of names) {
    if (!name.endsWith(".md")) continue;
    const kind = name.slice(0, -3);
    if (!isValidSummaryKind(kind)) continue;
    const raw = await readFile(join(dir, name), "utf8").catch(() => null);
    if (raw === null) continue;
    const { data, content } = parseMarkdown(raw);
    const generated = data.generated_at;
    out.push({
      kind,
      title: typeof data.title === "string" ? data.title : kind,
      generated_at:
        generated instanceof Date
          ? generated.toISOString()
          : typeof generated === "string"
            ? generated
            : new Date(0).toISOString(),
      sources: Array.isArray(data.sources)
        ? data.sources.filter((s): s is string => typeof s === "string")
        : [],
      body: content.trim(),
    });
  }
  // "whats-open" leads; the rest newest first.
  return out.sort((a, b) => {
    if (a.kind === "whats-open") return -1;
    if (b.kind === "whats-open") return 1;
    return b.generated_at.localeCompare(a.generated_at);
  });
}

export async function saveProjectSummary(
  slug: string,
  input: { kind: string; title: string; body: string; sources: string[] },
): Promise<ProjectSummary & { relative_path: string }> {
  const dir = await summariesDir(slug);
  await mkdir(dir, { recursive: true });
  const generated_at = new Date().toISOString();
  const path = join(dir, `${input.kind}.md`);
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(
    tmp,
    serializeMarkdown(
      { kind: input.kind, title: input.title, generated_at, sources: input.sources },
      `\n${input.body.trim()}\n`,
    ),
    "utf8",
  );
  await rename(tmp, path);
  return {
    ...input,
    body: input.body.trim(),
    generated_at,
    relative_path: join("Summaries", slug, `${input.kind}.md`),
  };
}
