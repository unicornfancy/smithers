import { NextResponse } from "next/server";

import { agentError, rejectIfNotLocal } from "@/lib/server/agent-api";
import { listAnsweredNeedsYou, listOpenNeedsYou } from "@/lib/server/needs-you";

export const dynamic = "force-dynamic";

/**
 * Open "needs you" entries across every project, in the order the Today page shows them.
 * With `?answered=1`, only the ones Katie approved or asked to change on the Today page.
 */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  try {
    const answered = new URL(request.url).searchParams.get("answered") === "1";
    return NextResponse.json({
      ok: true,
      data: answered ? await listAnsweredNeedsYou() : await listOpenNeedsYou(),
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
