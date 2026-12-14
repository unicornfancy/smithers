// Where call transcripts are kept.
//
// A transcript never sits in a call notes file. Notes are read by
// people in Obsidian and by agents; a transcript must reach neither by
// accident, so each one lives in its own file outside the vault, named
// after the notes file it belongs to. Only the web app reads this
// folder.

import { mkdir, stat, utimes } from "node:fs/promises";
import { basename, join } from "node:path";

import type { ResolvedVaultOptions } from "./config";
import { listMarkdownFiles, tryReadFile, writeFileAtomic } from "./fs";
import { vaultPaths } from "./paths";

/** The transcript file for a notes file, by the notes file's name. */
export function transcriptPathFor(
  opts: ResolvedVaultOptions,
  notesFilename: string,
): string {
  return join(opts.transcriptsPath, basename(notesFilename));
}

export async function writeStoredTranscript(
  opts: ResolvedVaultOptions,
  notesFilename: string,
  transcript: string,
): Promise<void> {
  await mkdir(opts.transcriptsPath, { recursive: true, mode: 0o700 });
  await writeFileAtomic(
    transcriptPathFor(opts, notesFilename),
    `${transcript.trim()}\n`,
  );
}

export async function readStoredTranscript(
  opts: ResolvedVaultOptions,
  notesFilename: string,
): Promise<string | null> {
  const raw = await tryReadFile(transcriptPathFor(opts, notesFilename));
  const text = raw?.trim();
  return text ? text : null;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
const TRANSCRIPT_HEADING = /^##[ \t]+Transcript[ \t]*\r?$/im;
const CHAT_HEADING = /^##[ \t]+Chat[ \t]*\r?$/m;

/**
 * Split a notes file into what stays and the transcript held under its
 * `## Transcript` heading. The transcript runs to the saved chat
 * section when there is one, otherwise to the end of the file. Returns
 * null when the file holds no transcript section.
 */
export function splitInlineTranscript(
  raw: string,
): { notes: string; transcript: string } | null {
  const bodyStart = FRONTMATTER.exec(raw)?.[0].length ?? 0;
  const body = raw.slice(bodyStart);
  const heading = TRANSCRIPT_HEADING.exec(body);
  if (!heading) return null;
  const start = bodyStart + heading.index;
  const afterHeading = start + heading[0].length;
  const chat = CHAT_HEADING.exec(raw.slice(afterHeading));
  const end = chat ? afterHeading + chat.index : raw.length;
  const before = raw.slice(0, start).trimEnd();
  const after = raw.slice(end).trimEnd();
  return {
    notes: after ? `${before}\n\n${after}\n` : `${before}\n`,
    transcript: raw.slice(afterHeading, end).trim(),
  };
}

export interface MoveInlineTranscriptsResult {
  /** Notes files looked at. */
  scanned: number;
  /** Files whose transcript was moved out (or would be, on a dry run). */
  moved: number;
  /** Files that held an empty transcript section, which was removed. */
  emptied: number;
  /** Files left alone, each with the reason. No transcript text. */
  skipped: Array<{ file: string; reason: string }>;
  dry_run: boolean;
}

/**
 * Move every transcript still sitting in a call notes file out to the
 * transcript store. For each file the transcript is written and read
 * back before the notes file is rewritten without it, and the notes
 * file keeps its modified time. Safe to run again: files without a
 * transcript section are not touched.
 */
export async function moveInlineTranscripts(
  opts: ResolvedVaultOptions,
  options: { dryRun?: boolean } = {},
): Promise<MoveInlineTranscriptsResult> {
  const dryRun = options.dryRun === true;
  const dir = vaultPaths(opts).callNotes;
  const result: MoveInlineTranscriptsResult = {
    scanned: 0,
    moved: 0,
    emptied: 0,
    skipped: [],
    dry_run: dryRun,
  };
  for (const file of await listMarkdownFiles(dir)) {
    result.scanned += 1;
    const abs = join(dir, file);
    const raw = await tryReadFile(abs);
    if (!raw) continue;
    const split = splitInlineTranscript(raw);
    if (!split) continue;
    try {
      if (split.transcript) {
        const stored = await readStoredTranscript(opts, file);
        if (stored !== null && stored !== split.transcript) {
          result.skipped.push({
            file,
            reason: "a different transcript is already stored for this file",
          });
          continue;
        }
        if (!dryRun && stored === null) {
          await writeStoredTranscript(opts, file, split.transcript);
          if ((await readStoredTranscript(opts, file)) !== split.transcript) {
            result.skipped.push({
              file,
              reason: "the stored copy did not match after writing",
            });
            continue;
          }
        }
      }
      if (!dryRun) {
        const { atime, mtime } = await stat(abs);
        await writeFileAtomic(abs, split.notes);
        await utimes(abs, atime, mtime);
      }
      if (split.transcript) result.moved += 1;
      else result.emptied += 1;
    } catch (err) {
      result.skipped.push({
        file,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return result;
}
