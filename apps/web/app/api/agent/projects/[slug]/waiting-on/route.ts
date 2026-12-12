import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { agentError, readJsonBody, rejectIfNotLocal } from "@/lib/server/agent-api";
import { getVault } from "@/lib/server/vault";
import {
  checkWaitingOnInput,
  listWaitingOn,
  saveWaitingOn,
  type WaitingOnInput,
} from "@/lib/server/waiting-on";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/** What other people owe on the project, as last saved. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  try {
    return NextResponse.json({ ok: true, data: await listWaitingOn(slug) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Replace the project's list of what other people owe. */
export async function PUT(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const problems = checkWaitingOnInput(body?.items);
  if (!body || problems.length > 0) return agentError(400, "bad-input", problems.join("; "));
  try {
    const vault = await getVault();
    if (!(await vault.readProject(slug))) {
      return agentError(404, "not-found", `No project with slug "${slug}"`);
    }
    const saved = await saveWaitingOn(slug, body.items as WaitingOnInput[]);
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({ ok: true, data: saved });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
