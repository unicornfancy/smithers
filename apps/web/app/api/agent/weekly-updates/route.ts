import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { getVault } from "@/lib/server/vault";
import { isoWeekId, isoWeekToMonday } from "@/lib/server/weekly-facts";
import { checkWeeklyPost, proposePosting } from "@/lib/server/weekly-reminder";

export const dynamic = "force-dynamic";

const ISO_WEEK_RE = /^\d{4}-W\d{2}$/i;

const ymd = (d: Date): string => d.toISOString().slice(0, 10);

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setUTCDate(d.getUTCDate() + days);
  return out;
}

/**
 * The week an agent means when it names none.
 *
 * Files are named for the *posting* week, as on /weekly-updates: the
 * update saved as Week N is posted on Week N's Monday and debriefs
 * Week N-1. Monday to Thursday that is the current ISO week, the same
 * answer the page gives. From Friday on, the work week being written up
 * is the one ending now, so the update belongs to next Monday's week.
 */
function defaultPostingWeek(now: Date): string {
  // The server's local calendar day, carried as a UTC date for the ISO helpers.
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const day = today.getUTCDay() || 7; // Mon=1 … Sun=7
  return isoWeekId(day >= 5 ? addDays(today, 7) : today);
}

/** Posting week and the Mon-Fri it debriefs, or null for a bad id. */
function weekWindow(isoWeek: string) {
  const monday = ISO_WEEK_RE.test(isoWeek) ? isoWeekToMonday(isoWeek) : null;
  if (!monday) return null;
  const id = isoWeekId(monday);
  return {
    iso_week: id,
    week: Number(id.slice(-2)),
    posting_week: { start: ymd(monday), end: ymd(addDays(monday, 6)) },
    covers: { start: ymd(addDays(monday, -7)), end: ymd(addDays(monday, -3)) },
    page: `/weekly-updates/${id}`,
  };
}

function resolveWeek(requested: string | undefined) {
  const iso = (requested ?? defaultPostingWeek(new Date())).toUpperCase();
  const window = weekWindow(iso);
  // isoWeekToMonday accepts W00 and W99; reject ids that do not round-trip.
  if (!window || window.iso_week !== iso) return null;
  return { ...window, defaulted: !requested };
}

/** One week's saved update: `?week=YYYY-WNN`, or the default posting week. */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const requested = new URL(request.url).searchParams.get("week")?.trim() || undefined;
  const week = resolveWeek(requested);
  if (!week) return agentError(400, "bad-input", "week must look like 2026-W19");
  try {
    if (new URL(request.url).searchParams.get("check") === "post") {
      const check = await checkWeeklyPost(week.iso_week);
      revalidatePath("/today");
      revalidatePath("/", "layout");
      if (!check.ok) return agentError(409, check.reason, check.message);
      const { ok: _ok, ...data } = check;
      return NextResponse.json({ ok: true, data: { ...week, ...data } });
    }
    const vault = await getVault();
    const saved = await vault.readWeeklyUpdate(week.iso_week);
    if (!saved) return NextResponse.json({ ok: true, data: { ...week, exists: false } });
    const { original_body, ...frontmatter } = saved.frontmatter;
    return NextResponse.json({
      ok: true,
      data: {
        ...week,
        exists: true,
        file: saved.relative_path,
        modified_at: saved.modified_at,
        frontmatter,
        // True once the body differs from the first pass kept in frontmatter.
        edited_since_first_pass:
          typeof original_body === "string" ? original_body.trim() !== saved.body.trim() : null,
        body: saved.body,
      },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** A post on a WordPress.com P2, or null. Returned normalised. */
function threadUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || !u.hostname.endsWith(".wordpress.com")) return null;
    if (u.pathname === "/" && !u.searchParams.get("p")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const BAD_THREAD = "thread_url must be the https link to a post on a wordpress.com P2";

/**
 * Record the team P2 post a saved week's update goes on, so the editor
 * shows it without searching. Leaves the body and first pass alone.
 */
export async function PATCH(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = await readJsonBody(request);
  if (!body) return agentError(400, "bad-input", "a JSON body is required");
  const week = resolveWeek(stringField(body, "iso_week"));
  if (!week) return agentError(400, "bad-input", "iso_week must look like 2026-W19");
  const posted = threadUrl(stringField(body, "posted_url"));
  if (stringField(body, "posted_url")) {
    if (!posted) return agentError(400, "bad-input", "posted_url must be the https link to the posted comment");
    try {
      const vault = await getVault();
      const existing = await vault.readWeeklyUpdate(week.iso_week);
      if (!existing) return agentError(404, "not-found", `No saved update for ${week.iso_week}.`);
      await vault.saveWeeklyUpdate({ iso_week: week.iso_week, body: existing.body, posted_url: posted });
      revalidatePath(week.page);
      return NextResponse.json({ ok: true, data: { ...week, file: existing.relative_path, posted_url: posted } });
    } catch (err) {
      return agentError(500, "error", err instanceof Error ? err.message : String(err));
    }
  }
  const url = threadUrl(stringField(body, "thread_url"));
  if (!url) return agentError(400, "bad-input", BAD_THREAD);
  try {
    const vault = await getVault();
    const existing = await vault.readWeeklyUpdate(week.iso_week);
    if (!existing) {
      return agentError(404, "not-found", `No saved update for ${week.iso_week}. Save the draft first.`);
    }
    await vault.saveWeeklyUpdate({
      iso_week: week.iso_week,
      body: existing.body,
      thread_url: url,
      thread_title: stringField(body, "thread_title"),
    });
    await proposePosting(week.iso_week);
    revalidatePath("/today");
    revalidatePath("/", "layout");
    revalidatePath(week.page);
    return NextResponse.json({
      ok: true,
      data: { ...week, file: existing.relative_path, thread_url: url },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/**
 * Save an agent-written update for one week. Refuses to replace an
 * existing file unless `force` is set, and then keeps a timestamped
 * copy of the old file beside it.
 */
export async function PUT(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = await readJsonBody(request);
  const text = body && typeof body.body === "string" ? body.body : "";
  if (!body || !text.trim()) return agentError(400, "bad-input", "body is required");
  const week = resolveWeek(stringField(body, "iso_week"));
  if (!week) return agentError(400, "bad-input", "iso_week must look like 2026-W19");
  const rawThread = stringField(body, "thread_url");
  const thread = threadUrl(rawThread);
  if (rawThread && !thread) return agentError(400, "bad-input", BAD_THREAD);
  const sources = Array.isArray(body.sources)
    ? body.sources.filter((s): s is string => typeof s === "string" && s.trim() !== "")
    : [];
  try {
    const vault = await getVault();
    const existing = await vault.readWeeklyUpdate(week.iso_week);
    if (existing && body.force !== true) {
      return NextResponse.json(
        {
          ok: false,
          reason: "exists",
          message: `${existing.relative_path} already exists. Read it with "weekly show ${week.iso_week}", then pass --force to replace it; the old file is kept as a timestamped backup beside it.`,
          data: { ...week, file: existing.relative_path, modified_at: existing.modified_at },
        },
        { status: 409 },
      );
    }
    const clean = text.replace(/\s+$/, "") + "\n";
    const saved = await vault.saveWeeklyUpdate({
      iso_week: week.iso_week,
      body: clean,
      generated_at: new Date().toISOString(),
      // The first pass, so the editor's learn-from-edits loop can diff
      // what she changes against what the agent wrote.
      original_body: clean,
      generated_by: "agent",
      sources,
      ...(thread ? { thread_url: thread, thread_title: stringField(body, "thread_title") } : {}),
      backup_existing: true,
    });
    await proposePosting(week.iso_week);
    revalidatePath("/today");
    revalidatePath("/", "layout");
    revalidatePath("/weekly-updates");
    revalidatePath(week.page);
    return NextResponse.json({
      ok: true,
      data: {
        ...week,
        file: saved.relative_path,
        replaced: Boolean(existing),
        backup: saved.backup_relative_path ?? null,
      },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
