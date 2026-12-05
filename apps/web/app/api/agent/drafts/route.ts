import { NextResponse } from "next/server";

import { agentError, rejectIfNotLocal } from "@/lib/server/agent-api";
import { draftRow } from "@/lib/server/agent-drafts";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

/** Every draft in the vault, in progress and archived, newest first. Text is left out. */
export async function GET(request: Request): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  try {
    const vault = await getVault();
    return NextResponse.json({ ok: true, data: (await vault.listDrafts()).map(draftRow) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
