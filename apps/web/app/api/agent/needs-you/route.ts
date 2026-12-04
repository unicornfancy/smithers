import { NextResponse } from "next/server";

import { agentError, rejectIfNotLocal } from "@/lib/server/agent-api";
import { listOpenNeedsYou } from "@/lib/server/needs-you";

export const dynamic = "force-dynamic";

/** Open "needs you" entries across every project, in the order the projects home shows them. */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  try {
    return NextResponse.json({ ok: true, data: await listOpenNeedsYou() });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
