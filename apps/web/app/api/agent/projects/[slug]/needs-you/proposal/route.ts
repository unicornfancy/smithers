import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { proposeNeedsYou } from "@/lib/server/needs-you";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/**
 * Attach what the agent would do about an open entry, for Katie to answer
 * on the Today page. There is deliberately no route for answering: only
 * the page records an approval.
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const id = body ? stringField(body, "id") : undefined;
  const mode = body ? stringField(body, "mode") : undefined;
  const summary = body ? stringField(body, "summary") : undefined;
  if (!body || !id || !summary) return agentError(400, "bad-input", "id and summary are required");
  if (mode !== "approve" && mode !== "draft" && mode !== "you") {
    return agentError(400, "bad-input", 'mode must be "approve", "draft" or "you"');
  }
  try {
    const entry = await proposeNeedsYou(slug, id, {
      mode,
      summary,
      detail: stringField(body, "detail"),
    });
    if (!entry) return agentError(404, "not-found", `No open entry "${id}" on "${slug}"`);
    revalidatePath("/today");
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({ ok: true, data: { entry } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
