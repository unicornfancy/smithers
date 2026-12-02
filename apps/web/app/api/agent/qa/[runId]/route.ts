import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { agentError, rejectIfNotLocal } from "@/lib/server/agent-api";
import { cancelQaRun, getQaRun } from "@/lib/server/kosh";
import { getKoshFindingsForRun } from "@/lib/server/kosh-findings";

export const dynamic = "force-dynamic";

/** Run status; once completed, also the flat findings list parsed from the archived report. */
export async function GET(
  request: Request,
  context: { params: Promise<{ runId: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { runId } = await context.params;
  try {
    const run = await getQaRun(runId);
    if (!run) return agentError(404, "not-found", `No QA run "${runId}"`);
    const findings =
      run.status === "completed"
        ? ((await getKoshFindingsForRun(runId))?.findings ?? [])
        : null;
    return NextResponse.json({
      ok: true,
      data: {
        run,
        findings,
        page: `/projects/${run.project_slug}/qa/${run.id}`,
      },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ runId: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { runId } = await context.params;
  try {
    const run = await getQaRun(runId);
    if (!run) return agentError(404, "not-found", `No QA run "${runId}"`);
    const cancelled = await cancelQaRun(runId);
    if (!cancelled) return agentError(409, "already-finished", "Run is not queued or running");
    revalidatePath(`/projects/${run.project_slug}/qa`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
