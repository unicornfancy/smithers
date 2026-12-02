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

const PRIORITIES = new Set(["high", "medium", "low"]);

/** Append an open item to a project through the same vault helper the workbench uses. */
export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const blocked = rejectIfNotLocal(request);
  if (blocked) return blocked;
  const { slug } = await context.params;
  const body = await readJsonBody(request);
  const text = body ? stringField(body, "text") : undefined;
  if (!body || !text) return agentError(400, "bad-input", "text is required");

  const priority = stringField(body, "priority");
  if (priority && !PRIORITIES.has(priority)) {
    return agentError(400, "bad-input", "priority must be high, medium or low");
  }
  const dueDate = stringField(body, "due_date");
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return agentError(400, "bad-input", "due_date must be YYYY-MM-DD");
  }

  try {
    const vault = await getVault();
    const project = await vault.readProject(slug);
    if (!project) return agentError(404, "not-found", `No project with slug "${slug}"`);
    if (project.source.kind === "hive-mind") {
      return agentError(409, "hive-mind-project", "Hive Mind projects are read-only from Smithers");
    }
    const result = await vault.appendProjectTask(slug, text, {
      priority: priority as "high" | "medium" | "low" | undefined,
      due_date: dueDate,
    });
    revalidatePath(`/projects/${slug}`);
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return agentError(500, "error", err instanceof Error ? err.message : String(err));
  }
}
