import { notFound } from "next/navigation";

import {
  filterFollowUpsForProject,
  parseProjectTasks,
  splitTasks,
  type FollowUp,
  type FollowUpRow,
  type HiveMindFollowUpsData,
} from "@smithers/vault";

export type LinkedFollowUpEntry = FollowUp & { has_activity: boolean };
export type LinkedFollowUpMap = Map<string, LinkedFollowUpEntry>;

import { LiveActivityFeed } from "@/components/live-activity-feed";
import { NeedsDecisionPanel } from "@/components/needs-decision-panel";
import { ZendeskThreadsPanel } from "@/components/zendesk-threads-panel";
import { type NeedsYouItem } from "@/components/needs-you-list";
import { PageShell } from "@/components/page-shell";
import { CopyThreadOpener } from "@/components/copy-thread-opener";
import { Markdown } from "@/components/markdown";
import { ProjectPathCard } from "@/components/project-path-card";
import { buildProjectPath } from "@/lib/project-path";
import { listNeedsYou, localToday } from "@/lib/server/needs-you";
import { listWaitingOn } from "@/lib/server/waiting-on";
import { type SectionDef } from "@/components/section-list";
import { WorkbenchLayoutSwitcher } from "@/components/workbench-layout-switcher";
import { WorkbenchHeader } from "@/components/workbench-header";
import { ProjectStatusCard } from "@/components/project-status-card";
import { HiveMindDraftsSection } from "@/components/hive-mind-drafts-section";
import { AgendaPanel } from "@/components/agenda-panel";
import { PartnerCard } from "@/components/partner-card";
import { ProjectHandoffSection } from "@/components/project-handoff-section";
import { ProjectLaunchPostSection } from "@/components/project-launch-post-section";
import { ProjectSitrepSection } from "@/components/project-sitrep-section";
import { ProjectBriefSection } from "@/components/project-brief-section";
import {
  CallNotesPanel,
  DraftsForProjectPanel,
  FollowUpsForProjectPanel,
  OpenItemsPanel,
  PartnerInfoPanel,
  PersonalNotesPanel,
  ProjectLogPanel,
} from "@/components/workbench-panels";
import { ProjectSummariesPanel } from "@/components/project-summaries-panel";
import { listProjectSummaries } from "@/lib/server/project-summaries";
import { getAgentRuntimeStatus } from "@/lib/server/agents";
import { loadConfig } from "@/lib/server/config";
import { listQaRuns } from "@/lib/server/kosh";
import { getMcpClient } from "@/lib/server/mcp";
import { findAgendaForPartner } from "@/lib/server/agenda-for-partner";
import { recordingMatchesProject } from "@/lib/server/recording-match";
import { getTranscriptionAdapter } from "@/lib/server/transcription";
import { detectStallsForProject } from "@/lib/server/stalls";
import { getVault } from "@/lib/server/vault";

interface Params {
  slug: string;
}

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const vault = await getVault();
  const project = vault.status().exists
    ? await vault.readProject(slug).catch(() => null)
    : null;
  return {
    title: project ? `${project.name} · Smithers` : "Project · Smithers",
  };
}

export default async function ProjectWorkbenchPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const vault = await getVault();

  if (!vault.status().exists) {
    notFound();
  }

  const detail = await vault.readProjectDetail(slug);
  if (!detail) {
    notFound();
  }

  const cfg = await loadConfig();
  // Pull project-scoped data in parallel.
  const mcp = await getMcpClient();
  const hmPartnerSlug = detail.hive_mind_partner_slug ?? detail.slug;
  const hmProjectSlug = detail.hive_mind_project_slug ?? detail.slug;
  // Bare absolute path (no file:// prefix). PartnerCard hands this to
  // an OpenInEditorButton which shells out to `open` / `xdg-open` —
  // browsers silently block file:// links from http:// pages, so the
  // old approach rendered a no-op link.
  const hmPartnerKnowledgePath = vault.options.hiveMindPath
    ? `${vault.options.hiveMindPath}/knowledge/partners/${hmPartnerSlug}/partner-knowledge.md`
    : null;
  const hmIsConfigured = Boolean(detail.hive_mind_partner_slug);
  const [
    allDrafts,
    allFollowUps,
    activityResult,
    partnerResult,
    recordingsResult,
    stalls,
    agentStatus,
    linearProject,
    linearPlan,
    linearUpdates,
    projectNotes,
    hiveMindPartner,
    callTranscripts,
    hiveMindDrafts,
    hiveMindZendesk,
    hiveMindFollowUps,
    hiveMindBrief,
    hiveMindProject,
    agendaForPartner,
    qaRuns,
    processedCallNotes,
    orphanCallNotes,
    driveActivityResult,
  ] = await Promise.all([
      vault.listDrafts().catch(() => []),
      vault
        .listFollowUps()
        .catch(() => ({ active: [], resolved: [] }) as never),
      mcp.contextA8C
        .listProjectActivity({
          project_slug: detail.slug,
          project_name: detail.name,
          limit: 20,
          refs: {
            github_repo: detail.github_repo,
            linear_project_id: detail.linear_project_id,
            linear_project_slug: detail.linear_project_slug,
            zendesk_tickets: detail.zendesk_tickets?.map((t) => t.id),
            slack_channel: detail.slack_channel,
            partner: detail.partner,
            p2_url: detail.p2_url,
          },
        })
        // First-run users on a fresh project: ContextA8C may not be
        // authed yet, and the transport itself can time out (MCP -32001)
        // before the resilience wrapper inside listProjectActivity gets
        // a chance to convert it into a SourceResult.ok=false. Degrade
        // the whole feed to empty rather than crashing the workbench.
        .catch(() => ({
          ok: true as const,
          data: [],
          from: "fresh" as const,
          fetched_at: new Date().toISOString(),
        })),
      detail.partner
        ? mcp.hiveMind
            .getPartner({ partner_slug: detail.partner })
            .catch(() => null)
        : Promise.resolve(null),
      (await getTranscriptionAdapter())
        .listRecordings({ limit: 200 })
        .catch(() => ({
          ok: true as const,
          data: [],
          from: "fresh" as const,
          fetched_at: new Date().toISOString(),
        })),
      detectStallsForProject(vault, detail.slug, detail.name).catch(() => ({
        items: [],
        counts: {
          force_decide: 0,
          escalate: 0,
          nudge: 0,
          next_nudge_upcoming: 0,
        },
      })),
      getAgentRuntimeStatus(),
      detail.linear_project_id
        ? mcp.linear.getProject(detail.linear_project_id).catch(() => null)
        : Promise.resolve(null),
      detail.linear_project_id
        ? mcp.linear.getProjectPlan(detail.linear_project_id).catch(() => null)
        : Promise.resolve(null),
      detail.linear_project_id
        ? mcp.linear.getProjectUpdates(detail.linear_project_id).catch(() => [])
        : Promise.resolve([]),
      vault.getHiveMindNotes(hmPartnerSlug, hmProjectSlug).catch(() => null),
      vault.getHiveMindPartner(hmPartnerSlug).catch(() => null),
      vault.getHiveMindCallTranscripts(hmPartnerSlug, hmProjectSlug).catch(() => []),
      vault.getHiveMindDrafts(hmPartnerSlug, hmProjectSlug).catch(() => []),
      vault.getHiveMindZendesk(hmPartnerSlug, hmProjectSlug).catch(() => null),
      vault.getHiveMindFollowUps(hmPartnerSlug, hmProjectSlug).catch(() => null),
      vault.getHiveMindBrief(hmPartnerSlug, hmProjectSlug).catch(() => null),
      vault.getHiveMindProject(hmPartnerSlug, hmProjectSlug).catch(() => null),
      findAgendaForPartner(detail.partner).catch(() => null),
      listQaRuns(detail.slug).catch(() => []),
      vault.listCallNotesForProject(detail.slug).catch(() => []),
      vault.listOrphanCallNotes().catch(() => []),
      (async () => {
        // Drive activity rides alongside the context-a8c feed when a
        // folder URL is set and the Drive MCP is configured. Parse the
        // folder id out of the URL; if either is missing, short-circuit
        // to an empty fresh result so the feed doesn't render a
        // "Drive degraded" badge for projects without Drive.
        const folderId = parseDriveFolderId(detail.google_drive_url);
        if (!folderId) {
          return {
            ok: true as const,
            data: [],
            from: "fresh" as const,
            fetched_at: new Date().toISOString(),
          };
        }
        const since = new Date(
          Date.now() - 14 * 24 * 60 * 60 * 1000,
        ).toISOString();
        return mcp.googleDrive
          .listFolderActivity({
            folder_id: folderId,
            project_slug: detail.slug,
            project_display: detail.name,
            since,
            limit: 20,
          })
          .catch(() => ({
            ok: true as const,
            data: [],
            from: "fresh" as const,
            fetched_at: new Date().toISOString(),
          }));
      })(),
    ]);

  // The status card still lists top-level issues and the sub-issues of
  // the first one under way; both now come from the one plan read.
  const linearPhaseIssues = (linearPlan?.issues ?? []).filter(
    (i) => !i.parentIdentifier,
  );
  const activePhaseIssue =
    linearPhaseIssues.find((i) => i.state.type === "started") ?? null;
  const activePhaseSubtasks = activePhaseIssue
    ? (linearPlan?.issues ?? []).filter(
        (i) => i.parentIdentifier === activePhaseIssue.identifier,
      )
    : [];

  const partnerProfile =
    partnerResult && partnerResult.ok
      ? partnerResult.data
      : (partnerResult?.cachedData ?? null);

  // Per-ticket summaries for the threads panel. One MCP call per
  // configured ticket — fan out in parallel, drop any that resolve to
  // null (parse failures or already-deleted tickets).
  // Read tickets straight from frontmatter — subject/status are
  // persisted at attach time, so the panel renders without an upstream
  // call. Bare-id entries (legacy) get rendered with subject:null and
  // can be backfilled via the panel's Refresh button.
  const zendeskTicketRefs = detail.zendesk_tickets ?? [];
  const zendeskTickets = zendeskTicketRefs.map((ref) => ({
    id: ref.id,
    subject: ref.subject ?? null,
    status: ref.status ?? null,
    priority: ref.priority ?? null,
    updated_at: ref.updated_at ?? null,
    url: `https://automattic.zendesk.com/agent/tickets/${ref.id}`,
  }));

  // Prefer Hive-Mind zendesk.md as the ticket source when connected.
  const effectiveZendeskTickets = hiveMindZendesk
    ? hiveMindZendesk.tickets.map((t) => ({
        id: String(t.ticket_id),
        subject: t.subject || null,
        status: t.status || null,
        priority: null as string | null,
        updated_at: null as string | null,
        url: t.url,
      }))
    : zendeskTickets;

  // Eager-fetch recent comments only for *active* tickets — closed
  // ones go into a folded disclosure that the user usually won't open,
  // so paying for the round-trip up front is wasteful. The panel
  // gracefully shows an empty disclosure when comments aren't passed.
  const activeTicketIds = new Set(
    zendeskTickets
      .filter((t) => {
        const s = t.status?.toLowerCase() ?? "";
        return s !== "solved" && s !== "closed";
      })
      .map((t) => t.id),
  );
  type ActivityList = Awaited<
    ReturnType<typeof mcp.contextA8C.fetchZendeskTicketActivity>
  >;
  const recentActivityByTicketId: Record<string, ActivityList> = {};
  await Promise.all(
    Array.from(activeTicketIds).map(async (id) => {
      try {
        recentActivityByTicketId[id] = await mcp.contextA8C
          .fetchZendeskTicketActivity(id, {
            projectSlug: detail.slug,
            limit: 5,
          });
      } catch {
        recentActivityByTicketId[id] = [];
      }
    }),
  );

  // Filter Fathom recordings to those whose title looks like it
  // belongs to this project — match against project name, partner
  // slug, or partner display name. Imperfect but cheap; the user
  // gets to see what hit and can tweak naming if matches are off.
  const allRecordings = recordingsResult.ok
    ? recordingsResult.data
    : (recordingsResult.cachedData ?? []);
  const projectRecordings = allRecordings.filter((r) =>
    recordingMatchesProject(r, {
      name: detail.name,
      partner: detail.partner,
      partner_display_name: partnerProfile?.display_name,
      fathom_search_terms: detail.fathom_search_terms,
      fathom_excluded_recording_ids: detail.fathom_excluded_recording_ids,
      partner_contact_emails: (hiveMindPartner?.contacts ?? []).map(
        (c) => c.email,
      ),
      partner_contact_names: (hiveMindPartner?.contacts ?? [])
        .map((c) => c.name?.trim())
        .filter((n): n is string => Boolean(n)),
    }),
  );

  // Cross-link Fathom recordings to any saved Call Notes file we've
  // already analyzed. Lookup is per-recording; cheap because the
  // helper only reads frontmatter on each candidate file.
  const savedCallNotesByRecordingId: Record<
    string,
    { relative_path: string; analyzed_at: string }
  > = {};
  await Promise.all(
    projectRecordings.map(async (r) => {
      const saved = await vault
        .findCallNotesByRecordingId(r.recording_id)
        .catch(() => null);
      if (saved) {
        savedCallNotesByRecordingId[r.recording_id] = {
          relative_path: saved.relative_path,
          analyzed_at: saved.analyzed_at,
        };
      }
    }),
  );

  // Filename-fallback for legacy Call Notes files that pre-date the
  // Process Call flow's frontmatter. Same matcher Fathom recordings
  // go through — the filename acts as the title. Merged into the
  // processed-calls list with empty recording_id; UI suppresses the
  // Process / View affordances and just shows date + title so the
  // call is visible on the workbench.
  const orphanProcessedNotes = orphanCallNotes
    .filter((o) =>
      recordingMatchesProject(
        { title: o.title, attendees: "" },
        {
          name: detail.name,
          partner: detail.partner,
          partner_display_name: partnerProfile?.display_name,
          fathom_search_terms: detail.fathom_search_terms,
        },
      ),
    )
    .map((o) => ({
      recording_id: "",
      recorded_at: o.recorded_at,
      title: o.title,
      summary: undefined,
    }));
  const mergedProcessedCallNotes = [
    ...processedCallNotes,
    ...orphanProcessedNotes,
  ].sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));

  const projectDrafts = allDrafts.filter(
    (d) => d.project_slug === detail.slug,
  );
  const projectFollowUps = {
    active: filterFollowUpsForProject(allFollowUps.active, detail),
    resolved: filterFollowUpsForProject(allFollowUps.resolved, detail),
  };

  // Prefer Hive-Mind follow-ups.md as the data source when connected.
  const detailName = detail.name;
  function hmFollowUpToVault(row: FollowUpRow): FollowUp {
    const st = row.source_type as "zendesk" | "github" | "slack" | undefined;
    return {
      follow_up_id: row.id,
      project: detailName,
      task: row.task,
      sent: row.sent_date || "",
      follow_up_by: row.follow_by || undefined,
      status: row.status.toLowerCase().includes("resolved") ? "resolved" : "waiting",
      source_type: st || undefined,
      source_ref: row.source_ref || undefined,
    };
  }
  const effectiveFollowUps = hiveMindFollowUps
    ? {
        active: hiveMindFollowUps.active.map(hmFollowUpToVault),
        resolved: hiveMindFollowUps.resolved.map(hmFollowUpToVault),
      }
    : projectFollowUps;

  // Merge Drive events into the activity feed. Drive lives in its own
  // MCP / cache, but the UI consumes a single feed so we splice it in
  // here, preserving the context-a8c result's ok/from status as the
  // source of truth (Drive degradation just thins out the feed).
  const driveEvents = driveActivityResult.ok
    ? driveActivityResult.data
    : (driveActivityResult.cachedData ?? []);
  const mergedActivityResult = activityResult.ok
    ? {
        ...activityResult,
        data: [...activityResult.data, ...driveEvents].sort(
          (a, b) => b.timestamp.localeCompare(a.timestamp),
        ),
      }
    : {
        ...activityResult,
        cachedData: [
          ...(activityResult.cachedData ?? []),
          ...driveEvents,
        ].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
      };

  // Build a map from source_ref → follow-up + whether the source shows activity
  // that arrived after the follow-up was sent (= response detected).
  const linkedFollowUpMap: LinkedFollowUpMap = new Map();
  const activityEvents = mergedActivityResult.ok
    ? mergedActivityResult.data
    : (mergedActivityResult.cachedData ?? []);
  for (const fu of projectFollowUps.active) {
    if (!fu.source_type || !fu.source_ref) continue;
    let has_activity = false;
    if (fu.source_type === "github") {
      // Event id format: github:{repo}:issue:{number}
      const match = activityEvents.find(
        (e) =>
          e.source === "github" &&
          e.id.endsWith(`:issue:${fu.source_ref}`) &&
          e.timestamp > (fu.sent ?? ""),
      );
      has_activity = Boolean(match);
    } else if (fu.source_type === "zendesk") {
      const ref = (detail.zendesk_tickets ?? []).find(
        (t) => t.id === fu.source_ref,
      );
      if (ref) {
        const s = (ref.status ?? "").toLowerCase();
        has_activity = s === "pending" || s === "solved";
      }
    }
    linkedFollowUpMap.set(fu.source_ref, { ...fu, has_activity });
  }

  const tasks = parseProjectTasks(detail.body);
  const { open, done } = splitTasks(tasks);

  const isPartner = detail.kind === "partner";

  const configuredSources = [
    {
      label: "Slack",
      configured: Boolean(detail.slack_channel),
      reason: !detail.slack_channel ? "no channel configured" : undefined,
    },
    {
      label: "GitHub",
      configured: Boolean(detail.github_repo),
      reason: !detail.github_repo ? "no repo configured" : undefined,
    },
    {
      label: "Linear",
      configured: Boolean(
        detail.linear_project_id || detail.linear_project_slug,
      ),
      reason:
        !detail.linear_project_id && !detail.linear_project_slug
          ? "no project configured"
          : undefined,
    },
    {
      label: "Zendesk",
      configured: (detail.zendesk_tickets ?? []).length > 0,
      reason:
        (detail.zendesk_tickets ?? []).length > 0
          ? undefined
          : "no tickets configured",
    },
    {
      label: "P2",
      // Anchored on the partner's own P2: comments on it + cross-posts
      // linking back to it. No p2_url → no P2 path at all.
      configured: Boolean(detail.p2_url),
      reason: detail.p2_url ? undefined : "no P2 url",
    },
    {
      label: "GDrive",
      configured: Boolean(detail.google_drive_url),
      reason: detail.google_drive_url ? undefined : "no folder url",
    },
  ];

  const sections: SectionDef[] = [];

  const summaries = await listProjectSummaries(detail.slug).catch(() => []);
  if (summaries.length > 0) {
    sections.push({
      id: "summaries",
      title: "Summaries",
      node: <ProjectSummariesPanel summaries={summaries} />,
    });
  }

  sections.push({
    id: "needs-decision",
    title: "Needs decision",
    node: (
      <NeedsDecisionPanel
        summary={stalls}
        apiKeyConfigured={agentStatus.configured}
      />
    ),
  });

  sections.push({
    id: "live-activity",
    title: "Live activity",
    node: (
      <LiveActivityFeed
        result={mergedActivityResult}
        configured={configuredSources}
        linkedFollowUps={linkedFollowUpMap}
        projectSlug={detail.slug}
        projectName={detail.name}
      />
    ),
  });

  if (linearProject) {
    sections.push({
      id: "project-status",
      title: "Project status",
      node: (
        <ProjectStatusCard
          linearProject={linearProject}
          linearPhaseIssues={linearPhaseIssues}
          activePhaseSubtasks={activePhaseSubtasks}
        />
      ),
    });
  }

  const briefTranscriptOptionsHm = callTranscripts.map((t) => ({
    path: `knowledge/partners/${hmPartnerSlug}/${hmProjectSlug}/call-transcripts/${t.filename}`,
    title: t.frontmatter.title ?? t.filename.replace(/\.md$/i, ""),
    date: t.frontmatter.date ?? null,
  }));
  // Merge local Smithers-processed call notes for this project so the
  // picker still offers them when the HM write failed silently or the
  // project isn't wired to Hive Mind yet. `local:<recording_id>` is a
  // sentinel scheme the brief action resolves via
  // `readCallNotesTranscriptByRecordingId`. Dedupe by title+date since
  // the same call may exist on both sides.
  const hmSeenKeys = new Set(
    briefTranscriptOptionsHm.map((t) => `${t.title}|${t.date ?? ""}`),
  );
  const briefTranscriptOptionsLocal = processedCallNotes
    .filter((c) => c.recording_id)
    .filter((c) => {
      const key = `${c.title}|${(c.recorded_at ?? "").slice(0, 10)}`;
      return !hmSeenKeys.has(key);
    })
    .map((c) => ({
      path: `local:${c.recording_id}`,
      title: `${c.title} (local)`,
      date: (c.recorded_at ?? null)?.slice(0, 10) ?? null,
    }));
  const briefTranscriptOptions = [
    ...briefTranscriptOptionsHm,
    ...briefTranscriptOptionsLocal,
  ];

  sections.push({
    id: "project-brief",
    title: "Project brief",
    node: (
      <ProjectBriefSection
        brief={hiveMindBrief}
        projectSlug={detail.slug}
        canGenerate={hmIsConfigured}
        transcripts={briefTranscriptOptions}
        initialDiscoveryDocUrl={hiveMindProject?.discovery_doc_url ?? ""}
        initialRegistrar={hiveMindPartner?.domain_registrar ?? ""}
        initialDns={hiveMindPartner?.dns_provider ?? ""}
      />
    ),
  });

  sections.push({
    id: "project-log",
    title: "Project log",
    node: (
      <ProjectLogPanel
        project={detail}
        projectNotes={projectNotes}
        linearUpdates={linearUpdates}
      />
    ),
  });

  sections.push({
    id: "project-sitrep",
    title: "SITREP",
    node: (
      <ProjectSitrepSection
        projectSlug={detail.slug}
        projectName={detail.name}
        p2Url={detail.p2_url}
      />
    ),
  });

  sections.push({
    id: "agenda",
    title: "Agenda",
    node: (
      <AgendaPanel
        agenda={agendaForPartner}
        projectName={detail.name}
        partnerSlug={detail.partner}
        editorHref={
          agendaForPartner
            ? `/agendas/${agendaSlug(agendaForPartner.filename)}`
            : null
        }
      />
    ),
  });

  sections.push({
    id: "open-items",
    title: "Open items",
    node: (
      <OpenItemsPanel
        projectSlug={detail.slug}
        projectName={detail.name}
        open={open}
        done={done}
        githubRepo={detail.github_repo}
      />
    ),
  });

  sections.push({
    id: "follow-ups",
    title: "Follow-ups",
    node: (
      <FollowUpsForProjectPanel
        followUps={effectiveFollowUps}
        projectName={detail.name}
        projectSlug={detail.slug}
        defaultWindowDays={cfg.follow_ups?.default_window_days ?? 7}
      />
    ),
  });

  sections.push({
    id: "drafts-for-project",
    title: "Drafts",
    node: (
      <div className="space-y-3">
        <DraftsForProjectPanel
          drafts={projectDrafts}
          projectName={detail.name}
        />
        {hiveMindDrafts.length > 0 ? (
          <HiveMindDraftsSection drafts={hiveMindDrafts} />
        ) : null}
      </div>
    ),
  });

  sections.push({
    id: "zendesk-threads",
    title: "Zendesk threads",
    node: (
      <ZendeskThreadsPanel
        projectSlug={detail.slug}
        tickets={effectiveZendeskTickets}
        refreshHints={[
          partnerProfile?.display_name ?? "",
          detail.partner ? detail.partner.replace(/-/g, " ") : "",
          detail.name,
        ].filter(Boolean)}
        contactEmails={(hiveMindPartner?.contacts ?? [])
          .map((c) => c.email?.trim())
          .filter((e): e is string => Boolean(e))}
        savedSearchTerms={detail.zendesk_search_terms ?? []}
        followUps={effectiveFollowUps}
        recentActivityByTicketId={recentActivityByTicketId}
        defaultSearchQuery={
          partnerProfile?.display_name ?? detail.partner ?? detail.name
        }
        alwaysShow={isPartner}
        linkedFollowUps={linkedFollowUpMap}
        projectName={detail.name}
      />
    ),
  });

  sections.push({
    id: "recent-calls",
    title: "Recent calls",
    node: (
      <CallNotesPanel
        projectSlug={detail.slug}
        projectName={detail.name}
        recordings={projectRecordings}
        savedNotesByRecordingId={savedCallNotesByRecordingId}
        callTranscripts={callTranscripts}
        processedCallNotes={mergedProcessedCallNotes}
        p2Url={detail.p2_url}
      />
    ),
  });

  if (isPartner) {
    sections.push({
      id: "partner-info",
      title: "Partner info",
      node: <PartnerInfoPanel project={detail} partner={partnerProfile} />,
    });
  }

  sections.push({
    id: "personal-notes",
    title: "Personal notes",
    node: (
      <PersonalNotesPanel projectSlug={detail.slug} notes={detail.notes} />
    ),
  });

  sections.push({
    id: "partner-profile",
    title: "Partner profile",
    node: (
      <PartnerCard
        partner={hiveMindPartner}
        editAbsPath={hmPartnerKnowledgePath}
        smithersEditHref={
          detail.hive_mind_partner_slug
            ? `/partner-knowledge/${detail.hive_mind_partner_slug}`
            : null
        }
        hmIsConfigured={hmIsConfigured}
      />
    ),
  });

  // Wrap-up artifacts (launch post + handoff). HM-gated since both
  // write into the project's HM folder. Launch-post sits right under
  // partner-profile in the knowledge tab — the post is a piece of
  // partner/project knowledge; handoff is the lifecycle-end action
  // below it.
  if (detail.hive_mind_partner_slug) {
    sections.push({
      id: "project-launch-post",
      title: "Launch post",
      node: (
        <ProjectLaunchPostSection
          projectSlug={detail.slug}
          defaultSiteUrl={detail.production_url}
        />
      ),
    });
    sections.push({
      id: "project-handoff",
      title: "Project handoff",
      node: (
        <ProjectHandoffSection
          projectSlug={detail.slug}
          preparedBy={cfg.identity.name ?? ""}
        />
      ),
    });
  }

  const workbenchCounts = {
    open_tasks: open.length,
    open_follow_ups: effectiveFollowUps.active.length,
    zendesk_tickets: (detail.zendesk_tickets ?? []).length,
    last_touched_at: detail.modified_at,
  };

  const needsYouItems: NeedsYouItem[] = (await listNeedsYou(detail.slug).catch(() => []))
    .filter((e) => !e.cleared_at)
    .sort((x, y) => x.since.localeCompare(y.since))
    .map((e) => ({ ...e, slug: detail.slug, projectName: detail.name }));
  const waitingOn = await listWaitingOn(detail.slug).catch(() => null);

  const path = buildProjectPath({
    plan: linearPlan,
    needs: needsYouItems,
    waiting: waitingOn?.items ?? [],
    myName: cfg.identity.name ?? "",
  });
  const launchDate = linearProject?.targetDate ?? null;
  const beforeLaunch =
    path.mode === "steps" &&
    launchDate !== null &&
    launchDate >= localToday() &&
    !["launched", "archived", "cold"].includes(detail.status);
  const pathNotice = !detail.linear_project_id
    ? "This project has no Linear project linked, so there are no steps. Everything open is listed by who has it."
    : !linearPlan
      ? "The steps could not be loaded from Linear. Everything open in Smithers is listed by who has it."
      : path.mode === "owners"
        ? "The Linear project has no milestones, so there are no steps. Everything open is listed by who has it."
        : null;

  const whatsOpen = summaries.find((s) => s.kind === "whats-open") ?? null;
  const threadNotes = summaries.find((s) => s.kind === "thread-notes") ?? null;
  const standing = whatsOpen ? splitStanding(whatsOpen.body) : null;
  const lastThread = threadNotes ? latestThreadEntry(threadNotes.body) : null;

  const lookupCaptions: Record<string, string> = {
    "recent-calls": countLabel(mergedProcessedCallNotes.length, "call"),
    "drafts-for-project": countLabel(projectDrafts.length + hiveMindDrafts.length, "draft"),
    "follow-ups": countLabel(effectiveFollowUps.active.length, "open follow-up"),
    "open-items": countLabel(open.length, "open item"),
    "zendesk-threads": countLabel(effectiveZendeskTickets.length, "thread"),
  };
  // Each section gets an anchor so "Look something up" can jump to it.
  const anchoredSections = sections.map((section) => ({
    ...section,
    node: (
      <div id={`look-${section.id}`} className="scroll-mt-28">
        {section.node}
      </div>
    ),
  }));

  return (
    <>
      <WorkbenchHeader
        project={detail}
        preparedBy={cfg.identity.name ?? ""}
        counts={workbenchCounts}
      />
      <PageShell className="max-w-[1600px] gap-8">
        <section className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <div className="flex min-w-0 flex-1 basis-96 flex-col gap-3">
            <h2 className="max-w-4xl font-serif text-3xl font-semibold leading-10 text-balance">
              {standing?.headline ?? "No summary of where this stands yet"}
            </h2>
            {standing?.rest ? (
              <Markdown source={standing.rest} className="max-w-3xl text-base leading-6" />
            ) : null}
            {!standing ? (
              <p className="text-muted-foreground max-w-3xl text-base leading-6">
                Ask for "what's open on {detail.name}" in a project thread and the summary shows here.
              </p>
            ) : null}
          </div>
          <CopyThreadOpener projectName={detail.name} />
        </section>

        <div className="grid items-start gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,2fr)]">
          <ProjectPathCard
            path={path}
            slug={detail.slug}
            title={beforeLaunch ? "What has to happen before launch" : "What has to happen next"}
            launchDate={launchDate}
            notice={pathNotice}
            linearUrl={linearProject?.url ?? null}
          />

          <div className="flex min-w-0 flex-col gap-8">
            <section className="flex flex-col gap-2">
              <h2 className="font-serif text-lg font-semibold">Since you last worked on this</h2>
              {lastThread ? (
                <>
                  <Markdown source={lastThread.body} className="text-sm" />
                  <p className="text-sm">
                    <a href="#look-summaries" className="text-primary hover:underline">
                      Thread notes from {lastThread.label}
                    </a>
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No thread notes yet. A project thread saves them when it ends.
                </p>
              )}
            </section>

            <nav aria-label="Look something up" className="flex flex-col gap-3">
              <h2 className="font-serif text-lg font-semibold">Look something up</h2>
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(130px,100%),1fr))] gap-x-6">
                {sections.map((section) => (
                  <li key={section.id} className="border-border border-t">
                    <a href={`#look-${section.id}`} className="group block py-2.5">
                      <span className="text-primary block text-sm font-semibold group-hover:underline">
                        {section.title}
                      </span>
                      {lookupCaptions[section.id] ? (
                        <span className="text-muted-foreground text-xs font-medium">
                          {lookupCaptions[section.id]}
                        </span>
                      ) : null}
                    </a>
                  </li>
                ))}
                <li className="border-border border-t">
                  <a href={`/projects/${detail.slug}/qa`} className="group block py-2.5">
                    <span className="text-primary block text-sm font-semibold group-hover:underline">
                      QA reports
                    </span>
                    <span className="text-muted-foreground text-xs font-medium">
                      {qaRuns.length === 0 ? "Not started" : countLabel(qaRuns.length, "run")}
                    </span>
                  </a>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <section className="flex flex-col gap-6">
          <h2 className="font-serif text-xl font-semibold">Everything on this project</h2>
          <WorkbenchLayoutSwitcher
            projectSlug={detail.slug}
            sections={anchoredSections}
            qaRunsCount={qaRuns.length}
          />
        </section>
      </PageShell>
    </>
  );
}

function countLabel(count: number, noun: string): string {
  return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
}

/**
 * The opening of a "what's open" summary, split into a one-sentence
 * headline and the rest of that paragraph. Markdown links and emphasis
 * are flattened in the headline, which renders as plain text.
 */
function splitStanding(body: string): { headline: string; rest: string } | null {
  const opening = body.split(/\n##\s/)[0]?.trim() ?? "";
  if (!opening || opening.startsWith("#")) return null;
  const paragraph = opening.split(/\n\s*\n/)[0]?.replace(/\s+/g, " ").trim() ?? "";
  if (!paragraph) return null;
  const match = /^(.+?[.!?])\s+(?=[A-Z"'\[])(.*)$/.exec(paragraph);
  const first = match?.[1] ?? paragraph;
  const headline = first
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\.$/, "");
  return { headline, rest: match?.[2] ?? "" };
}

/** The newest dated entry in the thread notes: its bullets, at most five. */
function latestThreadEntry(body: string): { label: string; body: string } | null {
  const match = /^##\s+(\d{4}-\d{2}-\d{2})[^\n]*\n([\s\S]*?)(?=\n##\s|$)/m.exec(body);
  if (!match?.[1] || !match[2]) return null;
  const bullets = match[2]
    .split("\n")
    .filter((line) => /^[-*]\s/.test(line))
    .slice(0, 5);
  if (bullets.length === 0) return null;
  const label = new Date(`${match[1]}T00:00:00`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
  return { label, body: bullets.join("\n") };
}

/**
 * Mirror of the slugifier used by /agendas/[slug] route — kept inline
 * here so we don't pull a "use server" file into the RSC page. Any
 * change to the slug shape needs to be made in both spots.
 */
function agendaSlug(filename: string): string {
  return filename
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Extract the folder ID from a Google Drive folder URL. Drive folder
 * URLs always look like `https://drive.google.com/drive/folders/<id>`
 * (with optional `?usp=…` trailing). Returns null when the input is
 * empty or doesn't match.
 */
function parseDriveFolderId(url: string | undefined): string | null {
  if (!url) return null;
  const m = /\/folders\/([A-Za-z0-9_-]+)/.exec(url);
  return m?.[1] ?? null;
}
