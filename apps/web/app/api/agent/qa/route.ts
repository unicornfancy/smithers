import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import {
  listQaRuns,
  startQaRun,
  type QaEnv,
  type QaTestType,
} from "@/lib/server/kosh";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

const ALL_TYPES: QaTestType[] = ["functional-design", "performance", "a11y", "aeo"];
const ENVS = new Set<QaEnv>(["local", "development", "staging", "production"]);

export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const project = new URL(request.url).searchParams.get("project");
  if (!project) return agentError(400, "bad-input", "?project=<slug> is required");
  try {
    return NextResponse.json({ ok: true, data: await listQaRuns(project) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/**
 * Queue Kosh runs for a project. `target` picks the project's saved
 * staging/production URL; `target_url` overrides it. Runs go through the
 * same queue as the QA page, so they show up there as they progress.
 */
export async function POST(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = await readJsonBody(request);
  const slug = body ? stringField(body, "project_slug") : undefined;
  if (!body || !slug) return agentError(400, "bad-input", "project_slug is required");

  const rawTypes = body.types;
  const types: QaTestType[] =
    rawTypes === undefined || rawTypes === "all"
      ? ALL_TYPES
      : Array.isArray(rawTypes)
        ? (rawTypes.filter((t): t is QaTestType =>
            ALL_TYPES.includes(t as QaTestType),
          ))
        : [];
  if (types.length === 0 || (Array.isArray(rawTypes) && types.length !== rawTypes.length)) {
    return agentError(400, "bad-input", `types must be "all" or a list drawn from: ${ALL_TYPES.join(", ")}`);
  }

  const envRaw = stringField(body, "env");
  if (envRaw && !ENVS.has(envRaw as QaEnv)) {
    return agentError(400, "bad-input", "env must be local, development, staging or production");
  }

  try {
    const vault = await getVault();
    const project = await vault.readProject(slug);
    if (!project) return agentError(404, "not-found", `No project with slug "${slug}"`);

    const target = stringField(body, "target");
    let url = stringField(body, "target_url");
    let env = envRaw as QaEnv | undefined;
    if (!url) {
      if (target !== "staging" && target !== "production") {
        return agentError(400, "bad-input", 'Pass target_url, or target: "staging" | "production"');
      }
      url = target === "staging" ? project.staging_url : project.production_url;
      if (!url) {
        return agentError(409, "no-url", `Project "${slug}" has no ${target}_url saved`);
      }
      // Saved URLs are often bare hosts ("www.example.com"); startQaRun wants a scheme.
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      env = env ?? target;
    }

    const runs: Array<{ run_id: string; test_type: QaTestType; queued_behind: number }> = [];
    for (const t of types) {
      const res = await startQaRun({ project_slug: slug, test_type: t, target_url: url, env });
      if (!res.ok) {
        revalidatePath(`/projects/${slug}/qa`);
        return NextResponse.json(
          {
            ok: false,
            reason: res.reason,
            message: `Queued ${runs.length}/${types.length}, then ${t} failed: ${res.message ?? res.reason}`,
            data: { runs },
          },
          { status: res.reason === "error" ? 500 : 409 },
        );
      }
      runs.push({ run_id: res.run_id, test_type: t, queued_behind: res.queued_behind });
    }
    revalidatePath(`/projects/${slug}/qa`);
    return NextResponse.json({ ok: true, data: { project_slug: slug, target_url: url, runs } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
