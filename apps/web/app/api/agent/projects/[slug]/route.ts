import { normalizeContacts, normalizeTeam, type UpdateProjectFrontmatterPatch } from "@smithers/vault";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { agentError, readJsonBody, rejectIfNotLocal } from "@/lib/server/agent-api";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

/** Full project context: frontmatter fields plus the body and sibling notes/agenda/deadlines files. */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  try {
    const vault = await getVault();
    const detail = await vault.readProjectDetail(slug);
    if (!detail) return agentError(404, "not-found", `No project with slug "${slug}"`);
    // Partner-level contacts live in the Hive Mind partner file. Surface them
    // here (read-only) so an agent sees every known contact in one lookup.
    let partner_contacts: unknown[] = [];
    const partnerSlug = detail.hive_mind_partner_slug ?? detail.partner;
    if (partnerSlug) {
      try {
        partner_contacts = (await vault.getHiveMindPartner(partnerSlug))?.contacts ?? [];
      } catch {
        partner_contacts = [];
      }
    }
    return NextResponse.json({ ok: true, data: { ...detail, partner_contacts } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Link and status fields the CLI may change; identity fields (name, slug, kind) stay with the UI's rename flow. */
const SETTABLE = [
  "status",
  "partner",
  "github_repo",
  "staging_url",
  "production_url",
  "figma_url",
  "designs_url",
  "kickoff_url",
  "google_drive_url",
  "p2_url",
  "slack_channel",
  "hive_mind_partner_slug",
  "hive_mind_project_slug",
  "reply_thread",
  "staging_notes",
] as const;

/** Registry lists. Each replaces the stored list; the CLI does the read-modify-write. */
const SETTABLE_LISTS = ["contacts", "team", "zendesk_tickets"] as const;

/** Update frontmatter fields. An empty string clears a field. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return agentError(400, "bad-input", "JSON body required");
  const allowed: readonly string[] = [...SETTABLE, ...SETTABLE_LISTS];
  const unknown = Object.keys(body).filter((k) => !allowed.includes(k));
  if (unknown.length > 0) {
    return agentError(400, "bad-input", `Cannot set: ${unknown.join(", ")}. Settable: ${allowed.join(", ")}`);
  }
  const patch: Record<string, unknown> = {};
  for (const key of SETTABLE) {
    const v = body[key];
    if (typeof v === "string") patch[key] = v;
  }
  if (Array.isArray(body.contacts)) patch.contacts = normalizeContacts(body.contacts) ?? [];
  if (Array.isArray(body.team)) patch.team = normalizeTeam(body.team) ?? [];
  if (Array.isArray(body.zendesk_tickets)) {
    // Keep rich refs as stored; accept bare ids for new entries.
    patch.zendesk_tickets = body.zendesk_tickets.filter(
      (t: unknown) => typeof t === "string" || (t !== null && typeof t === "object"),
    );
  }
  if (Object.keys(patch).length === 0) return agentError(400, "bad-input", "Nothing to set");
  try {
    const vault = await getVault();
    const project = await vault.readProject(slug);
    if (!project) return agentError(404, "not-found", `No project with slug "${slug}"`);
    if (project.source.kind === "hive-mind") {
      return agentError(409, "hive-mind-project", "Hive Mind projects are read-only here");
    }
    const res = await vault.updateProjectFrontmatter(slug, patch as UpdateProjectFrontmatterPatch);
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({ ok: true, data: { slug, changed: res.changed, set: patch } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
