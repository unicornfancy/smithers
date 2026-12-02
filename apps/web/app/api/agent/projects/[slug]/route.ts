import type { UpdateProjectFrontmatterPatch } from "@smithers/vault";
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
    return NextResponse.json({ ok: true, data: detail });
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
  "google_drive_url",
  "p2_url",
  "slack_channel",
  "hive_mind_partner_slug",
  "hive_mind_project_slug",
] as const;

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
  const unknown = Object.keys(body).filter((k) => !(SETTABLE as readonly string[]).includes(k));
  if (unknown.length > 0) {
    return agentError(400, "bad-input", `Cannot set: ${unknown.join(", ")}. Settable: ${SETTABLE.join(", ")}`);
  }
  const patch: Record<string, string> = {};
  for (const key of SETTABLE) {
    const v = body[key];
    if (typeof v === "string") patch[key] = v;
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
