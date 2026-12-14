import "server-only";

import {
  GENERAL_SLUG,
  type NeedsYouEntry,
  addNeedsYou,
  clearNeedsYou,
  decideNeedsYou,
  hasCurrentDecision,
  listNeedsYou,
  proposeNeedsYou,
} from "./needs-you";
import { getVault } from "./vault";
import { isoWeekId, isoWeekParts, isoWeekToMonday } from "./weekly-facts";

/** `source` on the reminder entries, so agents and this file can find them. */
export const WEEKLY_REMINDER_SOURCE = "Weekly update";

const ymd = (d: Date): string => d.toISOString().slice(0, 10);
const addDays = (d: Date, days: number): Date => {
  const out = new Date(d);
  out.setUTCDate(d.getUTCDate() + days);
  return out;
};
const longDay = (d: Date): string =>
  d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

let ensuredFor: string | null = null;
let inflight: Promise<void> | null = null;

/**
 * Put this week's weekly-update reminder on the Today page.
 *
 * Runs when the sidebar or the Today page loads. From Monday to Thursday
 * it adds one entry for the week, due that Monday, with a proposal to
 * draft the update. Approving it and saying "run my approvals" hands the
 * drafting to an agent. Once the week has an entry, open or cleared,
 * nothing more is added, so clearing it by hand keeps it gone.
 */
export function ensureWeeklyUpdateReminder(now = new Date()): Promise<void> {
  // The machine's own calendar day, carried as a UTC date for the ISO helpers.
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day = today.getUTCDay();
  if (day < 1 || day > 4) return Promise.resolve();
  const isoWeek = isoWeekId(today);
  if (ensuredFor === isoWeek) return Promise.resolve();
  inflight ??= ensure(today, isoWeek)
    .then(() => {
      ensuredFor = isoWeek;
    })
    .catch(() => {
      // A reminder that cannot be written must not break the page.
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

async function ensure(today: Date, isoWeek: string): Promise<void> {
  const { week, monday } = isoWeekParts(today);
  const since = ymd(monday);
  const text = `Weekly update for Week ${week}`;
  const entries = await listNeedsYou(GENERAL_SLUG);
  if (entries.some((e) => e.source === WEEKLY_REMINDER_SOURCE && e.since === since)) return;

  // An earlier week's reminder that was never answered is out of date.
  for (const e of entries) {
    if (e.source === WEEKLY_REMINDER_SOURCE && !e.cleared_at) {
      await clearNeedsYou(GENERAL_SLUG, e.id, "agent", "The week passed");
    }
  }

  const vault = await getVault();
  const saved = await vault.readWeeklyUpdate(isoWeek).catch(() => null);
  const page = `/weekly-updates/${isoWeek}`;
  const added = await addNeedsYou(GENERAL_SLUG, {
    kind: "item",
    text,
    since,
    due: since,
    source: WEEKLY_REMINDER_SOURCE,
    url: page,
  });
  if (added.outcome === "stays-cleared") return;

  const covers = `${longDay(addDays(monday, -7))} to ${longDay(addDays(monday, -3))}`;
  if (saved) {
    await proposePosting(isoWeek);
    return;
  }
  await proposeNeedsYou(GENERAL_SLUG, added.entry.id, {
    mode: "approve",
    summary: `Draft the Week ${week} update`,
    detail: [
      `Run the \`smithers-weekly-update\` skill for ${isoWeek}, which covers ${covers}.`,
      "",
      `It reads your sources, writes the update in your voice, finds the week's thread on the team P2 and saves the draft to the [weekly updates page](${page}).`,
      "",
      "Nothing is posted. The draft comes back here for you to read.",
    ].join("\n"),
  });
}

const POST_SUMMARY = (week: number) => `Post the Week ${week} update to the thread`;

/** True for the reminder entry while its proposal is the one that posts. */
export function isPostingProposal(e: Pick<NeedsYouEntry, "source" | "proposal">): boolean {
  return (
    e.source === WEEKLY_REMINDER_SOURCE &&
    e.proposal?.mode === "approve" &&
    e.proposal.summary.startsWith("Post the Week ")
  );
}

/** The ISO week a reminder entry is for, from the Monday it has waited since. */
export function reminderWeek(e: Pick<NeedsYouEntry, "since">): string | null {
  const d = new Date(`${e.since}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : isoWeekId(d);
}

/**
 * Once a week's draft is saved, turn its reminder into the step that
 * posts it: an approval when the thread is known, a note for her when it
 * is not. Called whenever an agent saves the draft or its thread link.
 * The proposal names no text: the Today page shows the saved draft as it
 * stands, and `checkWeeklyPost` only passes a draft unchanged since her yes.
 */
export async function proposePosting(isoWeek: string): Promise<void> {
  const monday = isoWeekToMonday(isoWeek);
  if (!monday) return;
  const vault = await getVault();
  const saved = await vault.readWeeklyUpdate(isoWeek).catch(() => null);
  if (!saved || saved.frontmatter.posted_url) return;
  const { week } = isoWeekParts(monday);
  const since = ymd(monday);
  const page = `/weekly-updates/${isoWeek}`;
  const added = await addNeedsYou(GENERAL_SLUG, {
    kind: "item",
    text: `Weekly update for Week ${week}`,
    since,
    due: since,
    source: WEEKLY_REMINDER_SOURCE,
    url: page,
  });
  if (added.outcome === "stays-cleared") return;
  const thread = saved.frontmatter.thread_url;
  if (!thread) {
    await proposeNeedsYou(GENERAL_SLUG, added.entry.id, {
      mode: "you",
      summary: `The Week ${week} draft is saved, but its thread was not found`,
      detail: `The draft is on the [weekly updates page](${page}). The week's thread on the team P2 was not up when it was written. Ask the agent to look again, or post it yourself and clear this.`,
    });
    return;
  }
  const title = saved.frontmatter.thread_title?.replace(/[[\]]/g, "") || "the week's thread";
  await proposeNeedsYou(GENERAL_SLUG, added.entry.id, {
    mode: "approve",
    summary: POST_SUMMARY(week),
    detail: [
      `Posts the saved draft as a comment, in your name, on [${title}](${thread}).`,
      "",
      `The draft is shown here as it is saved right now, and that is the text that gets posted. Edit it on the [weekly updates page](${page}) first. If it changes after you approve, the approval stops counting and this comes back for a new answer.`,
    ].join("\n"),
  });
}

export type WeeklyPostCheck =
  | { ok: true; entry_id: string; thread_url: string; thread_title?: string; body: string; approved_at: string }
  | { ok: false; reason: string; message: string };

/**
 * Whether a week's update may be posted right now. Passes only when the
 * posting proposal carries her current approval and the saved draft has
 * not changed since she gave it. A draft edited after the approval loses
 * it, so the entry goes back on the Today page.
 */
export async function checkWeeklyPost(isoWeek: string): Promise<WeeklyPostCheck> {
  const no = (reason: string, message: string): WeeklyPostCheck => ({ ok: false, reason, message });
  const monday = isoWeekToMonday(isoWeek);
  if (!monday) return no("bad-input", "week must look like 2026-W19");
  const vault = await getVault();
  const saved = await vault.readWeeklyUpdate(isoWeek);
  if (!saved) return no("no-draft", `No saved update for ${isoWeek}.`);
  if (saved.frontmatter.posted_url) {
    return no("already-posted", `Already posted: ${saved.frontmatter.posted_url}`);
  }
  const thread = saved.frontmatter.thread_url;
  if (!thread) return no("no-thread", "No thread link is saved with this week's update.");
  const since = ymd(monday);
  const entry = (await listNeedsYou(GENERAL_SLUG)).find(
    (e) => e.source === WEEKLY_REMINDER_SOURCE && e.since === since && !e.cleared_at,
  );
  if (!entry || !isPostingProposal(entry)) {
    return no("not-proposed", "There is no open proposal to post this week's update.");
  }
  const decision = hasCurrentDecision(entry) ? entry.decision : undefined;
  if (!decision || decision.answer !== "approved") {
    return no("not-approved", "She has not approved posting this draft on the Today page.");
  }
  if (!saved.modified_at || new Date(saved.modified_at).getTime() > new Date(decision.at).getTime()) {
    await decideNeedsYou(GENERAL_SLUG, entry.id, "undo");
    return no(
      "edited-after-approval",
      "The draft changed after she approved it, so the approval no longer counts. It is back on the Today page for a new answer.",
    );
  }
  if (/\[NOTE:/i.test(saved.body)) {
    return no("has-notes", "The draft still has a [NOTE: ...] marker in it. It is not final.");
  }
  if (!saved.body.trim()) return no("empty", "The saved draft is empty.");
  return {
    ok: true,
    entry_id: entry.id,
    thread_url: thread,
    thread_title: saved.frontmatter.thread_title,
    body: saved.body,
    approved_at: decision.at,
  };
}
