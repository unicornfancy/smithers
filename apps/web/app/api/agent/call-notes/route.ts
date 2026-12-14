import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";

import matter from "gray-matter";
import { NextResponse } from "next/server";

import { agentError, rejectIfNotLocal } from "@/lib/server/agent-api";
import { loadConfig } from "@/lib/server/config";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

/**
 * Saved call notes for agents, without the transcript.
 *
 * Transcripts must never reach an agent session. They are kept in a
 * store outside the vault, but a notes file written before that store
 * existed can still hold one under a "Transcript" heading, so this
 * route stays the way an agent reads call notes: it returns the body
 * up to that heading and nothing after it. The frontmatter's analysis
 * block is left out too; the body carries the same notes.
 */
const TRANSCRIPT_HEADING = /^#{1,6}\s+(full\s+|raw\s+)?transcript\b.*$/im;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function notesOnly(body: string): { notes: string; transcript_removed: boolean } {
  const at = body.search(TRANSCRIPT_HEADING);
  return at < 0
    ? { notes: body.trim(), transcript_removed: false }
    : { notes: body.slice(0, at).trim(), transcript_removed: true };
}

function text(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** `?file=<name>` for one call's notes; otherwise the list, newest first, with `since` and `project` filters. */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const params = new URL(request.url).searchParams;
  const since = params.get("since")?.trim();
  if (since && !DATE_RE.test(since)) return agentError(400, "bad-input", "since must be YYYY-MM-DD");
  const project = params.get("project")?.trim();
  const wanted = params.get("file")?.trim();
  try {
    const dir = join((await loadConfig()).paths.vault, "Call Notes");
    if (wanted) {
      // A bare file name inside the folder, never a path.
      const name = basename(wanted.endsWith(".md") ? wanted : `${wanted}.md`);
      const raw = await readFile(join(dir, name), "utf8").catch(() => null);
      if (raw === null) return agentError(404, "not-found", `No call notes file "${name}"`);
      const parsed = matter(raw);
      return NextResponse.json({
        ok: true,
        data: {
          file: name,
          title: text(parsed.data.title),
          recorded_at: text(parsed.data.recorded_at),
          project_slug: text(parsed.data.project_slug),
          call_type: text(parsed.data.call_type),
          ...notesOnly(parsed.content),
        },
      });
    }
    const names = (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".md"));
    const rows = [];
    for (const name of names) {
      const raw = await readFile(join(dir, name), "utf8").catch(() => null);
      if (raw === null) continue;
      const data = matter(raw).data;
      const recorded = text(data.recorded_at) ?? (/^\d{4}-\d{2}-\d{2}/.exec(name)?.[0] ?? null);
      const slug = text(data.project_slug);
      if (since && (!recorded || recorded.slice(0, 10) < since)) continue;
      if (project && slug !== project) continue;
      rows.push({
        file: name,
        title: text(data.title),
        recorded_at: recorded,
        project_slug: slug,
        call_type: text(data.call_type),
      });
    }
    rows.sort((a, b) => (b.recorded_at ?? "").localeCompare(a.recorded_at ?? ""));
    return NextResponse.json({ ok: true, data: rows });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/**
 * `{ "action": "move-transcripts", "dry_run"?: true }` moves every
 * transcript still held in a call notes file out to the transcript
 * store. The answer carries counts and file names, never transcript
 * text.
 */
export async function POST(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    dry_run?: unknown;
  } | null;
  if (body?.action !== "move-transcripts") {
    return agentError(400, "bad-input", 'action must be "move-transcripts"');
  }
  try {
    const vault = await getVault();
    const data = await vault.moveInlineTranscripts({ dryRun: body.dry_run === true });
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
