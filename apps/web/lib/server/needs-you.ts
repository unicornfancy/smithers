import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { loadConfig } from "./config";

/**
 * Things waiting on Katie, per project. Agents write them; the projects
 * home lists the open ones across every project.
 *
 * One file per project at `<vault>/Summaries/<project-slug>/needs-you.json`,
 * next to the agent summaries and outside `Projects/` for the same reason.
 *
 * Two kinds:
 * - `reply-owed`: the partner wrote last on the project's reply thread.
 *   Identified by the date of that message, so the same unanswered
 *   message is never listed twice and stays cleared once cleared.
 * - `item`: anything else an agent filed under "Needs you".
 *
 * An entry is cleared, never deleted, so a hand-cleared entry is not
 * re-opened by the next agent check.
 */
export type NeedsYouKind = "reply-owed" | "item";

export interface NeedsYouEntry {
  id: string;
  kind: NeedsYouKind;
  text: string;
  /** Where to act: the ticket, issue or thread. */
  url?: string;
  /** Day it started waiting, YYYY-MM-DD. */
  since: string;
  /** Where the agent found it, e.g. "Zendesk 123". */
  source?: string;
  /** Day it has to be done by, YYYY-MM-DD, when a source gives one. */
  due?: string;
  /**
   * Kept off the Today page until this day, YYYY-MM-DD. The entry stays
   * open; it is only out of sight. Set from the Today page, or by an agent
   * when a source names the day it can next be acted on.
   */
  hidden_until?: string;
  /** Why it is hidden, e.g. "Partner asked to check back mid-January". */
  hidden_note?: string;
  /**
   * The project step this belongs to: a Linear milestone name, or "" for
   * "Everything else". Left out when nobody has said.
   */
  step?: string;
  /** Who set `step`. A step Katie set by hand is never changed by an agent. */
  step_by?: "agent" | "hand";
  created_at: string;
  cleared_at?: string;
  /** "agent" when a check found it resolved, "hand" when cleared from the page. */
  cleared_by?: "agent" | "hand";
  cleared_note?: string;
  /** Where to check what was done when an agent cleared it, e.g. the posted update. */
  cleared_url?: string;
  /** What the agent would do about it, prepared for the Today page. */
  proposal?: NeedsYouProposal;
  /** Katie's answer to the current proposal. Only the Today page writes this. */
  decision?: NeedsYouDecision;
}

/**
 * - `approve`: the agent can do it, and waits for a yes (a Linear date, a project update).
 * - `draft`: the agent drafted something Katie sends herself.
 * - `you`: only Katie can do it; the proposal says who to ask or what to decide.
 */
export type NeedsYouProposalMode = "approve" | "draft" | "you";

export interface NeedsYouProposal {
  mode: NeedsYouProposalMode;
  /** One sentence: the action. */
  summary: string;
  /** The prepared content, markdown: the exact change, the draft text, or where the draft is. */
  detail?: string;
  /**
   * The saved draft this proposal is about (`draft_id` in the vault's
   * Drafts folder), shown as a "Review draft" link. A pointer only: it is
   * not part of the text an answer covers, and it is never an answer.
   */
  draft_id?: string;
  /**
   * Ready-made answers Katie can pick with one click, e.g. three dates.
   * Each is a complete answer in a few words. Only set when the sources
   * give a real, closed set of choices.
   */
  options?: string[];
  prepared_at: string;
}

export type NeedsYouAnswer = "approved" | "changes" | "skipped";

export interface NeedsYouDecision {
  answer: NeedsYouAnswer;
  note?: string;
  /** The option she picked, when the proposal offered options. Always one of `proposal.options`. */
  choice?: string;
  at: string;
  /** `prepared_at` of the proposal that was answered, so a yes never carries over to a changed proposal. */
  proposal_at: string;
}

/**
 * Where entries that belong to no project live, such as the Monday
 * weekly-update reminder. Not a project: it has no project page.
 */
export const GENERAL_SLUG = "general";
export const GENERAL_LABEL = "General";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;

/** Today in the machine's own time zone, YYYY-MM-DD. */
export function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** True while an entry is hidden from the Today page. */
export function isHidden(e: NeedsYouEntry, today = localToday()): boolean {
  return Boolean(e.hidden_until && e.hidden_until > today);
}

/** True when the entry is a reply owed, or its due day is today or past. */
export function isUrgent(e: NeedsYouEntry, today = localToday()): boolean {
  return e.kind === "reply-owed" || Boolean(e.due && e.due <= today);
}

export function isValidSince(since: string): boolean {
  return DATE_RE.test(since) && !Number.isNaN(new Date(`${since}T00:00:00Z`).getTime());
}

async function summariesRoot(): Promise<string> {
  const config = await loadConfig();
  return join(config.paths.vault, "Summaries");
}

async function readEntries(slug: string): Promise<NeedsYouEntry[]> {
  const raw = await readFile(join(await summariesRoot(), slug, "needs-you.json"), "utf8").catch(
    () => null,
  );
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NeedsYouEntry[]) : [];
  } catch {
    return [];
  }
}

async function writeEntries(slug: string, entries: NeedsYouEntry[]): Promise<void> {
  const dir = join(await summariesRoot(), slug);
  await mkdir(dir, { recursive: true });
  const path = join(dir, "needs-you.json");
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
  await rename(tmp, path);
}

function entryId(kind: NeedsYouKind, since: string, text: string): string {
  if (kind === "reply-owed") return `reply-owed:${since}`;
  return `item:${createHash("sha1").update(text.toLowerCase()).digest("hex").slice(0, 10)}`;
}

/** Every entry for one project, open and cleared. */
export async function listNeedsYou(slug: string): Promise<NeedsYouEntry[]> {
  return readEntries(slug);
}

/** Open entries across all projects: replies owed first, then longest-waiting first. */
export async function listOpenNeedsYou(): Promise<Array<NeedsYouEntry & { slug: string }>> {
  let slugs: string[];
  try {
    slugs = await readdir(await summariesRoot());
  } catch {
    return [];
  }
  const out: Array<NeedsYouEntry & { slug: string }> = [];
  for (const slug of slugs) {
    if (!SLUG_RE.test(slug)) continue;
    for (const e of await readEntries(slug)) {
      if (!e.cleared_at) out.push({ ...e, slug });
    }
  }
  return out.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "reply-owed" ? -1 : 1;
    return a.since.localeCompare(b.since);
  });
}

export interface AddNeedsYouResult {
  entry: NeedsYouEntry;
  /** "added", "updated" (same entry, new text or link), or "stays-cleared". */
  outcome: "added" | "updated" | "stays-cleared";
}

/**
 * Add an entry, or update the open one with the same identity. A newer
 * reply-owed entry replaces the project's older open one. An entry that
 * was already cleared stays cleared.
 */
export async function addNeedsYou(
  slug: string,
  input: {
    kind: NeedsYouKind;
    text: string;
    since: string;
    url?: string;
    source?: string;
    due?: string;
    step?: string;
  },
): Promise<AddNeedsYouResult> {
  const entries = await readEntries(slug);
  const id = entryId(input.kind, input.since, input.text);
  const now = new Date().toISOString();
  const existing = entries.find((e) => e.id === id);
  if (existing?.cleared_at) return { entry: existing, outcome: "stays-cleared" };

  if (input.kind === "reply-owed") {
    for (const e of entries) {
      if (e.kind === "reply-owed" && !e.cleared_at && e.id !== id) {
        e.cleared_at = now;
        e.cleared_by = "agent";
        e.cleared_note = "Replaced by a newer partner message";
      }
    }
  }
  if (existing) {
    existing.text = input.text;
    existing.url = input.url ?? existing.url;
    existing.source = input.source ?? existing.source;
    existing.due = input.due ?? existing.due;
    if (input.step !== undefined && existing.step_by !== "hand") {
      existing.step = input.step;
      existing.step_by = "agent";
    }
    await writeEntries(slug, entries);
    return { entry: existing, outcome: "updated" };
  }
  const entry: NeedsYouEntry = {
    id,
    kind: input.kind,
    text: input.text,
    url: input.url,
    since: input.since,
    source: input.source,
    due: input.due,
    ...(input.step !== undefined ? { step: input.step, step_by: "agent" as const } : {}),
    created_at: now,
  };
  entries.push(entry);
  await writeEntries(slug, entries);
  return { entry, outcome: "added" };
}

/**
 * Clear open entries. `idOrKind` is an entry id, or "reply-owed" to clear
 * whatever reply is currently owed. Returns the entries it cleared.
 */
export async function clearNeedsYou(
  slug: string,
  idOrKind: string,
  by: "agent" | "hand",
  note?: string,
  url?: string,
): Promise<NeedsYouEntry[]> {
  const entries = await readEntries(slug);
  const now = new Date().toISOString();
  const cleared: NeedsYouEntry[] = [];
  for (const e of entries) {
    if (e.cleared_at) continue;
    if (e.id === idOrKind || (idOrKind === "reply-owed" && e.kind === "reply-owed")) {
      e.cleared_at = now;
      e.cleared_by = by;
      if (note) e.cleared_note = note;
      if (url) e.cleared_url = url;
      cleared.push(e);
    }
  }
  if (cleared.length > 0) await writeEntries(slug, entries);
  return cleared;
}

/**
 * Hide an open entry from the Today page until a day, or show it again
 * with `until: null`. Nothing else about the entry changes: it stays open,
 * and its proposal and answer are untouched.
 */
export async function hideNeedsYou(
  slug: string,
  id: string,
  until: string | null,
  note?: string,
): Promise<NeedsYouEntry | null> {
  const entries = await readEntries(slug);
  const entry = findOpenEntry(entries, id);
  if (!entry) return null;
  if (until === null) {
    delete entry.hidden_until;
    delete entry.hidden_note;
  } else {
    entry.hidden_until = until;
    if (note?.trim()) entry.hidden_note = note.trim();
    else delete entry.hidden_note;
  }
  await writeEntries(slug, entries);
  return entry;
}

/**
 * Put an open entry under a project step, or under "Everything else" with
 * `step: ""`. `step: null` forgets the choice, so the entry goes back to
 * wherever its link places it. An agent cannot move an entry Katie placed
 * by hand; it gets the entry back unchanged with `kept: true`.
 */
export async function setNeedsYouStep(
  slug: string,
  id: string,
  step: string | null,
  by: "agent" | "hand",
): Promise<{ entry: NeedsYouEntry; kept: boolean } | null> {
  const entries = await readEntries(slug);
  const entry = findOpenEntry(entries, id);
  if (!entry) return null;
  if (by === "agent" && entry.step_by === "hand") return { entry, kept: true };
  if (step === null) {
    delete entry.step;
    delete entry.step_by;
  } else {
    entry.step = step.trim();
    entry.step_by = by;
  }
  await writeEntries(slug, entries);
  return { entry, kept: false };
}

/**
 * Attach or replace the proposal on an open entry. A changed proposal drops
 * any earlier answer: approval is for the exact text Katie saw.
 */
export async function proposeNeedsYou(
  slug: string,
  id: string,
  input: {
    mode: NeedsYouProposalMode;
    summary: string;
    detail?: string;
    draft_id?: string;
    options?: string[];
  },
): Promise<NeedsYouEntry | null> {
  const entries = await readEntries(slug);
  const entry = findOpenEntry(entries, id);
  if (!entry) return null;
  // Leaving `draft_id` out keeps the link an unchanged proposal already has,
  // so re-running the same propose neither drops the link nor the answer.
  const draftId = input.draft_id ?? entry.proposal?.draft_id;
  const options = input.options && input.options.length > 0 ? input.options : undefined;
  const sameOptions = (entry.proposal?.options ?? []).join("\n") === (options ?? []).join("\n");
  const same =
    sameOptions &&
    entry.proposal?.mode === input.mode &&
    entry.proposal.summary === input.summary &&
    (entry.proposal.detail ?? "") === (input.detail ?? "") &&
    entry.proposal.draft_id === draftId;
  if (!same) {
    const textChanged =
      !sameOptions ||
      entry.proposal?.mode !== input.mode ||
      entry.proposal.summary !== input.summary ||
      (entry.proposal.detail ?? "") !== (input.detail ?? "");
    entry.proposal = {
      mode: input.mode,
      summary: input.summary,
      detail: input.detail,
      // New text without a draft named starts clean: the old link was for the old text.
      draft_id: textChanged ? input.draft_id : draftId,
      ...(options ? { options } : {}),
      prepared_at: new Date().toISOString(),
    };
    delete entry.decision;
    await writeEntries(slug, entries);
  }
  return entry;
}

function findOpenEntry(entries: NeedsYouEntry[], id: string): NeedsYouEntry | undefined {
  return entries.find(
    (e) => !e.cleared_at && (e.id === id || (id === "reply-owed" && e.kind === "reply-owed")),
  );
}

export type DraftLinkCheck =
  | { ok: true; entry: NeedsYouEntry }
  | { ok: false; reason: "not-found" | "no-proposal" | "answered"; message: string };

/**
 * Whether a draft can be linked to an open entry's current proposal without
 * touching an answer. Read-only, so a caller can check before it writes a draft.
 */
export async function checkDraftLink(slug: string, id: string): Promise<DraftLinkCheck> {
  return draftLinkState(findOpenEntry(await readEntries(slug), id), slug, id);
}

function draftLinkState(entry: NeedsYouEntry | undefined, slug: string, id: string): DraftLinkCheck {
  if (!entry) {
    return { ok: false, reason: "not-found", message: `No open entry "${id}" on "${slug}"` };
  }
  if (!entry.proposal) {
    return {
      ok: false,
      reason: "no-proposal",
      message: `"${entry.id}" has no proposal to link a draft to. Run needs propose first, or pass --draft to it.`,
    };
  }
  if (hasCurrentDecision(entry)) {
    return {
      ok: false,
      reason: "answered",
      message:
        `Katie already answered the proposal on "${entry.id}" (${entry.decision?.answer}). ` +
        "A draft cannot be linked under an answer she gave without seeing it. " +
        "Prepare a new proposal with needs propose --draft, which puts it back on Today for a new answer.",
    };
  }
  return { ok: true, entry };
}

/**
 * Point an open entry's current, unanswered proposal at a saved draft.
 *
 * This is a link and nothing else: the proposal's text and `prepared_at`
 * stay as they are, no decision is written, and the entry is not cleared.
 * A proposal Katie has already answered is refused rather than changed, so
 * linking can neither discard her answer nor carry it over to a proposal
 * that now shows something she did not see.
 */
export async function linkDraftToNeedsYou(
  slug: string,
  id: string,
  draftId: string,
): Promise<DraftLinkCheck> {
  const entries = await readEntries(slug);
  const state = draftLinkState(findOpenEntry(entries, id), slug, id);
  if (!state.ok || !state.entry.proposal) return state;
  if (state.entry.proposal.draft_id !== draftId) {
    state.entry.proposal.draft_id = draftId;
    await writeEntries(slug, entries);
  }
  return state;
}

/** Record Katie's answer to the current proposal. Called from the Today page only. */
export async function decideNeedsYou(
  slug: string,
  id: string,
  answer: NeedsYouAnswer | "undo",
  note?: string,
  /** One of the proposal's options. Anything else is ignored, so an answer never names a choice she was not shown. */
  choice?: string,
): Promise<void> {
  const entries = await readEntries(slug);
  const entry = entries.find((e) => e.id === id && !e.cleared_at);
  if (!entry?.proposal) return;
  if (answer === "undo") delete entry.decision;
  else {
    const picked = choice && entry.proposal.options?.includes(choice) ? choice : undefined;
    if (choice && !picked) return;
    entry.decision = {
      answer,
      note: note?.trim() || undefined,
      ...(picked ? { choice: picked } : {}),
      at: new Date().toISOString(),
      proposal_at: entry.proposal.prepared_at,
    };
  }
  await writeEntries(slug, entries);
}

/** True when the entry carries an answer to the proposal it currently shows. */
export function hasCurrentDecision(e: NeedsYouEntry): boolean {
  return Boolean(e.proposal && e.decision && e.decision.proposal_at === e.proposal.prepared_at);
}

/** Open entries Katie approved or asked to change, waiting for an agent to act. */
export async function listAnsweredNeedsYou(): Promise<Array<NeedsYouEntry & { slug: string }>> {
  return (await listOpenNeedsYou()).filter(
    (e) => hasCurrentDecision(e) && e.decision?.answer !== "skipped",
  );
}

/** Entries an agent cleared in the last `hours`, newest first. */
export async function listRecentlyClearedByAgent(
  hours: number,
): Promise<Array<NeedsYouEntry & { slug: string }>> {
  let slugs: string[];
  try {
    slugs = await readdir(await summariesRoot());
  } catch {
    return [];
  }
  const cutoff = Date.now() - hours * 3_600_000;
  const out: Array<NeedsYouEntry & { slug: string }> = [];
  for (const slug of slugs) {
    if (!SLUG_RE.test(slug)) continue;
    for (const e of await readEntries(slug)) {
      if (e.cleared_at && e.cleared_by === "agent" && new Date(e.cleared_at).getTime() >= cutoff) {
        out.push({ ...e, slug });
      }
    }
  }
  return out.sort((a, b) => (b.cleared_at ?? "").localeCompare(a.cleared_at ?? ""));
}
