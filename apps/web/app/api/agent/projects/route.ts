import type { ProjectKind, ProjectStatus } from "@smithers/vault";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { buildProjectFrontmatterFromForm } from "@/lib/server/project-create";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

/** Compact project list for the `smithers` CLI: enough to resolve a name to a slug and a site URL. */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  try {
    const vault = await getVault();
    const projects = await vault.listProjects();
    return NextResponse.json({
      ok: true,
      data: projects.map((p) => ({
        slug: p.slug,
        name: p.name,
        kind: p.kind,
        status: p.status,
        partner: p.partner ?? null,
        staging_url: p.staging_url ?? null,
        production_url: p.production_url ?? null,
        github_repo: p.github_repo ?? null,
        source: p.source.kind,
        modified_at: p.modified_at,
      })),
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

const KINDS = new Set<ProjectKind>(["partner", "team", "personal"]);
const STATUSES = new Set<ProjectStatus>([
  "research", "planning", "active", "hot", "secondary", "cold", "at-risk", "launched", "archived",
]);

/**
 * Create a vault project. Same frontmatter builder as the New Project form,
 * plus the link fields the form leaves for the edit page.
 */
export async function POST(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = await readJsonBody(request);
  const name = body ? stringField(body, "name") : undefined;
  if (!body || !name) return agentError(400, "bad-input", "name is required");

  const kind = (stringField(body, "kind") ?? "partner") as ProjectKind;
  if (!KINDS.has(kind)) return agentError(400, "bad-input", "kind must be partner, team or personal");
  const status = stringField(body, "status") as ProjectStatus | undefined;
  if (status && !STATUSES.has(status)) {
    return agentError(400, "bad-input", `status must be one of: ${[...STATUSES].join(", ")}`);
  }
  const partner = stringField(body, "partner");
  if (kind === "partner" && !partner) {
    return agentError(400, "bad-input", "partner (the Hive Mind partner slug) is required for partner projects");
  }
  const tickets = Array.isArray(body.zendesk_tickets)
    ? body.zendesk_tickets.filter((t): t is string => typeof t === "string")
    : [];

  const frontmatter = buildProjectFrontmatterFromForm({
    name,
    kind,
    partner_slug: partner,
    linear_url: stringField(body, "linear_url"),
    github_input: stringField(body, "github"),
    staging_url: stringField(body, "staging_url"),
    slack_channel: stringField(body, "slack_channel"),
    zendesk_tickets_text: tickets.join("\n"),
    p2_url: stringField(body, "p2_url"),
    nda: body.nda === true,
    tags_csv: stringField(body, "tags"),
  });
  const production = stringField(body, "production_url");
  if (production) frontmatter.production_url = production;
  const figma = stringField(body, "figma_url");
  if (figma) frontmatter.figma_url = figma;
  const designs = stringField(body, "designs_url");
  if (designs) frontmatter.designs_url = designs;
  const kickoff = stringField(body, "kickoff_url");
  if (kickoff) frontmatter.kickoff_url = kickoff;
  const drive = stringField(body, "google_drive_url");
  if (drive) frontmatter.google_drive_url = drive;

  try {
    const vault = await getVault();
    const created = await vault.createProject({
      name,
      slug: stringField(body, "slug"),
      kind,
      status,
      frontmatter,
    });
    revalidatePath("/");
    revalidatePath("/projects");
    return NextResponse.json({
      ok: true,
      data: { slug: created.slug, file: created.relative_path, page: `/projects/${created.slug}` },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const conflict = /already (exists|used)/.test(message);
    return agentError(conflict ? 409 : 400, conflict ? "exists" : "bad-input", message);
  }
}
