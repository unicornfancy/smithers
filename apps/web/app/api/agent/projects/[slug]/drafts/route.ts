import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import {
  agentError,
  readJsonBody,
  rejectIfNotLocal,
  stringField,
} from "@/lib/server/agent-api";
import { DRAFT_CHANNELS, draftPagePath, draftRow } from "@/lib/server/agent-drafts";
import { checkDraftLink, linkDraftToNeedsYou } from "@/lib/server/needs-you";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/** The project's drafts, in progress and archived, newest first. Text is left out. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  try {
    const vault = await getVault();
    const drafts = (await vault.listDrafts()).filter((d) => d.project_slug === slug);
    return NextResponse.json({ ok: true, data: drafts.map(draftRow) });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}

/**
 * Save a draft an agent wrote, attached to the project, so it shows on
 * /drafts, in the editor and on the project's Drafts tab like any other.
 *
 * The first pass is kept twice as the baseline for learning from Katie's
 * edits: `original_body` in frontmatter, which the app's own archive loop
 * reads, and a plain copy in `Drafts/Originals/`, which is what agents
 * writing drafts by hand have always left there.
 *
 * Saving is all this does. Nothing is sent anywhere, and with `needs` the
 * entry only gains a link: it is not answered and not cleared.
 */
export async function POST(request: Request, context: Context): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const title = body ? stringField(body, "title") : undefined;
  const rawText = body && typeof body.body === "string" ? body.body : "";
  if (!body || !title || !rawText.trim()) {
    return agentError(400, "bad-input", "title and body are required");
  }
  const channel = stringField(body, "channel");
  if (channel && !(DRAFT_CHANNELS as readonly string[]).includes(channel)) {
    return agentError(400, "bad-input", `channel must be one of: ${DRAFT_CHANNELS.join(", ")}`);
  }
  const needs = stringField(body, "needs");
  try {
    const vault = await getVault();
    const project = await vault.readProject(slug);
    if (!project) return agentError(404, "not-found", `No project with slug "${slug}"`);

    // Check the link before writing, so a refused link leaves no stray draft.
    if (needs) {
      const check = await checkDraftLink(slug, needs);
      if (!check.ok) {
        return agentError(check.reason === "not-found" ? 404 : 409, check.reason, check.message);
      }
    }

    // The title becomes the file's H1; drop the same heading from the text if it leads with it.
    const lines = rawText.trim().split("\n");
    const first = /^#\s+(.*)$/.exec(lines[0] ?? "");
    const text =
      first && first[1]?.trim().toLowerCase() === title.toLowerCase()
        ? lines.slice(1).join("\n").trim()
        : rawText.trim();
    if (!text) return agentError(400, "bad-input", "body has no text besides the title");

    const saved = await vault.createDraftFromAi({
      project_slug: slug,
      title,
      body: text,
      original_body: text,
      source_agent: stringField(body, "source_agent") ?? "agent",
      channel,
      thread: stringField(body, "thread"),
      save_original_copy: true,
    });

    let linked: { id: string } | { error: string } | undefined;
    if (needs) {
      const link = await linkDraftToNeedsYou(slug, needs, saved.draft_id);
      linked = link.ok ? { id: link.entry.id } : { error: link.message };
    }

    revalidatePath("/drafts");
    revalidatePath(`/projects/${slug}`);
    if (needs) revalidatePath("/today");
    return NextResponse.json({
      ok: true,
      data: {
        draft_id: saved.draft_id,
        file: saved.relative_path,
        path: saved.absolute_path,
        original: saved.original_relative_path ?? null,
        page: draftPagePath(saved.draft_id),
        ...(linked ? { needs: linked } : {}),
      },
    });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
