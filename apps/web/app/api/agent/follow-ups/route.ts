import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  try {
    const vault = await getVault();
    return NextResponse.json({ ok: true, data: await vault.listFollowUps() });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

export async function POST(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const body = await readJsonBody(request);
  const project = body ? stringField(body, "project") : undefined;
  const task = body ? stringField(body, "task") : undefined;
  if (!body || !project || !task) {
    return agentError(400, "bad-input", "project and task are required");
  }
  const followUpBy = stringField(body, "follow_up_by");
  if (followUpBy && !DATE.test(followUpBy)) {
    return agentError(400, "bad-input", "follow_up_by must be YYYY-MM-DD");
  }
  try {
    const vault = await getVault();
    const result = await vault.appendFollowUp({
      project,
      task,
      follow_up_by: followUpBy,
      source: stringField(body, "source"),
    });
    revalidatePath("/follow-ups");
    revalidatePath("/today");
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
