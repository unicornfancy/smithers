import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { proposeNeedsYou } from "@/lib/server/needs-you";
import { getVault } from "@/lib/server/vault";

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
  const draftId = stringField(body, "draft_id");
  let options: string[] | undefined;
  if (body.options !== undefined) {
    const list = Array.isArray(body.options)
      ? body.options.filter((o): o is string => typeof o === "string").map((o) => o.trim()).filter(Boolean)
      : [];
    if (list.length < 2 || list.length > 5 || new Set(list).size !== list.length) {
      return agentError(400, "bad-input", "options must be 2 to 5 different choices");
    }
    if (list.some((o) => o.length > 60)) {
      return agentError(400, "bad-input", "each option must be 60 characters or fewer");
    }
    options = list;
  }
  try {
    if (draftId) {
      // Only a saved draft of this project (or one not attached to any) can be linked.
      const draft = await (await getVault()).readDraft(draftId);
      if (!draft || (draft.project_slug && draft.project_slug !== slug)) {
        return agentError(404, "not-found", `No draft "${draftId}" on "${slug}"`);
      }
    }
    const entry = await proposeNeedsYou(slug, id, {
      mode,
      summary,
      detail: stringField(body, "detail"),
      draft_id: draftId,
      options,
    });
    if (!entry) return agentError(404, "not-found", `No open entry "${id}" on "${slug}"`);
    revalidatePath("/today");
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({ ok: true, data: { entry } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
