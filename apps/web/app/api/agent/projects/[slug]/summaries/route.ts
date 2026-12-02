import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import {
  isValidSummaryKind,
  listProjectSummaries,
  saveProjectSummary,
} from "@/lib/server/project-summaries";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  try {
    return NextResponse.json({ ok: true, data: await listProjectSummaries(slug) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Save (or replace) one summary kind for a project. Shown on the project page with its age. */
export async function PUT(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const kind = body ? stringField(body, "kind") : undefined;
  const text = body ? stringField(body, "body") : undefined;
  if (!body || !kind || !text) return agentError(400, "bad-input", "kind and body are required");
  if (!isValidSummaryKind(kind)) {
    return agentError(400, "bad-input", "kind must be lowercase letters, digits and hyphens");
  }
  const sources = Array.isArray(body.sources)
    ? body.sources.filter((s): s is string => typeof s === "string" && s.trim() !== "")
    : [];
  try {
    const vault = await getVault();
    const project = await vault.readProject(slug);
    if (!project) return agentError(404, "not-found", `No project with slug "${slug}"`);
    const saved = await saveProjectSummary(slug, {
      kind,
      title: stringField(body, "title") ?? kind,
      body: text,
      sources,
    });
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({
      ok: true,
      data: {
        kind: saved.kind,
        generated_at: saved.generated_at,
        file: saved.relative_path,
        page: `/projects/${slug}`,
      },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
