import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import {
  GENERAL_SLUG,
  addNeedsYou,
  clearNeedsYou,
  hideNeedsYou,
  isValidSince,
  listNeedsYou,
  setNeedsYouStep,
} from "@/lib/server/needs-you";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

async function projectExists(slug: string): Promise<boolean> {
  if (slug === GENERAL_SLUG) return true;
  const vault = await getVault();
  return Boolean(await vault.readProject(slug));
}

/** Every entry for the project, open and cleared. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  try {
    return NextResponse.json({ ok: true, data: await listNeedsYou(slug) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Add an entry, or update the open one with the same identity. */
export async function POST(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const text = body ? stringField(body, "text") : undefined;
  const since = body ? stringField(body, "since") : undefined;
  const kind = body ? (stringField(body, "kind") ?? "item") : "item";
  if (!body || !text || !since) return agentError(400, "bad-input", "text and since are required");
  if (kind !== "reply-owed" && kind !== "item") {
    return agentError(400, "bad-input", 'kind must be "reply-owed" or "item"');
  }
  if (!isValidSince(since)) return agentError(400, "bad-input", "since must be YYYY-MM-DD");
  const due = stringField(body, "due");
  if (due && !isValidSince(due)) return agentError(400, "bad-input", "due must be YYYY-MM-DD");
  try {
    if (!(await projectExists(slug))) {
      return agentError(404, "not-found", `No project with slug "${slug}"`);
    }
    const result = await addNeedsYou(slug, {
      kind,
      text,
      since,
      url: stringField(body, "url"),
      source: stringField(body, "source"),
      due,
      step: stringField(body, "step"),
    });
    revalidatePath("/projects");
    revalidatePath("/today");
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Clear an entry by id, or the reply currently owed with id "reply-owed". */
export async function DELETE(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const id = body ? stringField(body, "id") : undefined;
  if (!body || !id) return agentError(400, "bad-input", "id is required");
  try {
    const cleared = await clearNeedsYou(
      slug,
      id,
      "agent",
      stringField(body, "note"),
      stringField(body, "url"),
    );
    revalidatePath("/projects");
    revalidatePath("/today");
    return NextResponse.json({ ok: true, data: { cleared } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/**
 * Change one thing about an open entry: hide it from the Today page until a
 * day (`until`, or "now" to show it again), or put it under a project step
 * (`step`, a milestone name; "none" for "Everything else"; "auto" to forget).
 */
export async function PATCH(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const id = body ? stringField(body, "id") : undefined;
  const until = body ? stringField(body, "until") : undefined;
  const step = body && typeof body.step === "string" ? body.step.trim() : undefined;
  if (body && id && step) {
    try {
      const value = step === "auto" ? null : step === "none" ? "" : step;
      const result = await setNeedsYouStep(slug, id, value, "agent");
      if (!result) return agentError(404, "not-found", `No open entry "${id}" on "${slug}"`);
      revalidatePath(`/projects/${slug}`);
      return NextResponse.json({ ok: true, data: result });
    } catch (err) {
      return agentError(500, "error", err instanceof Error ? err.message : String(err));
    }
  }
  if (!body || !id || !until) return agentError(400, "bad-input", "id and until (or step) are required");
  if (until !== "now" && !isValidSince(until)) {
    return agentError(400, "bad-input", 'until must be YYYY-MM-DD, or "now" to show it again');
  }
  try {
    const entry = await hideNeedsYou(slug, id, until === "now" ? null : until, stringField(body, "note"));
    if (!entry) return agentError(404, "not-found", `No open entry "${id}" on "${slug}"`);
    revalidatePath("/projects");
    revalidatePath("/today");
    return NextResponse.json({ ok: true, data: { entry } });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
