import "server-only";

import {
  GENERAL_SLUG,
  addNeedsYou,
  clearNeedsYou,
  listNeedsYou,
  proposeNeedsYou,
} from "./needs-you";
import { getVault } from "./vault";
import { isoWeekId, isoWeekParts } from "./weekly-facts";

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
    await proposeNeedsYou(GENERAL_SLUG, added.entry.id, {
      mode: "you",
      summary: `The Week ${week} draft is already saved. Read it and post it.`,
      detail: `The draft is on the [weekly updates page](${page}). Clear this once the update is posted.`,
    });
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
