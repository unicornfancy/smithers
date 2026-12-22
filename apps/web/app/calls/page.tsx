import type { CallRecordingRef } from "@smithers/mcp-client";

import { AddExternalCallDialog } from "@/components/add-external-call-dialog";
import { AppHeader } from "@/components/app-header";
import { CallsTable } from "@/components/calls-table";
import { PageShell } from "@/components/page-shell";
import {
  LegacyCallsList,
  SavedCallsList,
  type SavedCallRow,
} from "@/components/saved-calls-list";
import { loadPartnerContactsBySlug } from "@/lib/server/partner-contacts";
import { recordingMatchesProject } from "@/lib/server/recording-match";
import { getTranscriptionAdapter } from "@/lib/server/transcription";
import { getVault } from "@/lib/server/vault";

export const metadata = {
  title: "Calls · Smithers",
};

export const dynamic = "force-dynamic";

export interface CallRow {
  recording: CallRecordingRef;
  /** Projects that match this recording, in display order. */
  matchedProjects: { slug: string; name: string }[];
}

export default async function CallsPage() {
  const vault = await getVault();
  const transcription = await getTranscriptionAdapter();

  const [projects, recordingsResult, savedNotes, legacyNotes] =
    await Promise.all([
      vault.listProjects().catch(() => []),
      // The recording provider is optional now: a failed or throwing
      // listing just means no "to process" section.
      transcription
        .listRecordings({ limit: 50 })
        .catch(() => ({ ok: false as const, cachedData: undefined })),
      vault.listSavedCallNotes().catch(() => []),
      vault.listOrphanCallNotes().catch(() => []),
    ]);

  const projectNameBySlug = new Map(projects.map((p) => [p.slug, p.name]));
  const savedIds = new Set(savedNotes.map((n) => n.recording_id));
  const savedRows: SavedCallRow[] = savedNotes.map((n) => ({
    recording_id: n.recording_id,
    title: n.title,
    recorded_at: n.recorded_at,
    summary: n.summary,
    scoping: n.call_type === "scoping",
    project: n.project_slug
      ? {
          slug: n.project_slug,
          name: projectNameBySlug.get(n.project_slug) ?? n.project_slug,
        }
      : undefined,
  }));

  // Recordings that already have saved notes show in the saved list.
  const recordings = (
    recordingsResult.ok
      ? recordingsResult.data
      : (recordingsResult.cachedData ?? [])
  ).filter((rec) => !savedIds.has(rec.recording_id));

  const partnerContactsBySlug = await loadPartnerContactsBySlug(
    vault,
    projects,
  );

  const rows: CallRow[] = recordings.map((rec) => ({
    recording: rec,
    matchedProjects: projects
      .filter((p) => {
        if (p.kind !== "partner" && p.kind !== "team") return false;
        const signals = partnerContactsBySlug.get(p.slug);
        return recordingMatchesProject(rec, {
          ...p,
          partner_contact_emails: signals?.emails,
          partner_contact_names: signals?.names,
        });
      })
      .map((p) => ({ slug: p.slug, name: p.name })),
  }));

  const matched = rows.filter((r) => r.matchedProjects.length > 0);
  const unmatched = rows.filter((r) => r.matchedProjects.length === 0);

  const projectPicker = projects
    .filter((p) => p.kind === "partner" || p.kind === "team")
    .map((p) => ({ slug: p.slug, name: p.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const addCall = (
    <AddExternalCallDialog
      projects={projectPicker}
      label="Add call"
      size="default"
      variant="default"
    />
  );

  return (
    <>
      <AppHeader
        title="Calls"
        subtitle={
          recordings.length > 0
            ? `${savedRows.length} saved · ${recordings.length} recordings to process`
            : `${savedRows.length} saved`
        }
        actions={addCall}
      />
      <PageShell>
        <div className="space-y-8">
          {savedRows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-12 text-center">
              <p className="font-medium">No calls saved yet</p>
              <p className="text-muted-foreground max-w-md text-sm">
                Paste or upload a transcript and Smithers will write the
                notes. Leave the project empty for a team call.
              </p>
              {addCall}
            </div>
          ) : (
            <section>
              <h2 className="text-muted-foreground mb-3 text-sm font-medium uppercase tracking-wide">
                Saved calls ({savedRows.length})
              </h2>
              <SavedCallsList rows={savedRows} />
            </section>
          )}

          {recordings.length > 0 ? (
            <CallsTable
              matched={matched}
              unmatched={unmatched}
              projectPicker={projectPicker}
            />
          ) : null}

          {legacyNotes.length > 0 ? (
            <LegacyCallsList rows={legacyNotes} />
          ) : null}
        </div>
      </PageShell>
    </>
  );
}
