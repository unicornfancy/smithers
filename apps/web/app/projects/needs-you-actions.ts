"use server";

import { revalidatePath } from "next/cache";

import {
  clearNeedsYou,
  decideNeedsYou,
  hideNeedsYou,
  isValidSince,
  localToday,
} from "@/lib/server/needs-you";

function refresh(slug: string): void {
  revalidatePath("/today");
  revalidatePath("/projects");
  revalidatePath(`/projects/${slug}`);
}

/** Clear one entry by hand, e.g. after answering on a call. */
export async function clearNeedsYouByHand(formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  await clearNeedsYou(slug, id, "hand");
  refresh(slug);
}

/**
 * Record Katie's answer to an agent's proposal. This is the only place an
 * approval is written; agents read it and act, they cannot set it.
 *
 * The answer is bound per button (`formAction={action.bind(null, "approved")}`)
 * rather than read from the clicked button's name and value: React leaves
 * the submitter out of the form data it sends to a server action.
 */
export async function answerNeedsYouProposal(
  answer: "approved" | "changes" | "skipped" | "undo",
  formData: FormData,
): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  const note = formData.get("note");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  if (answer !== "approved" && answer !== "changes" && answer !== "skipped" && answer !== "undo") return;
  await decideNeedsYou(slug, id, answer, typeof note === "string" ? note : undefined);
  refresh(slug);
}

/**
 * Hide one entry from the Today page until a day (`until`, YYYY-MM-DD), or
 * show it again when `until` is "now". The entry stays open either way.
 */
export async function hideNeedsYouUntil(until: string, formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  if (until === "now") {
    await hideNeedsYou(slug, id, null);
  } else {
    // "pick" reads the day from the form's date field.
    const picked = formData.get("until");
    const day = until === "pick" ? (typeof picked === "string" ? picked : "") : until;
    if (!isValidSince(day) || day <= localToday()) return;
    await hideNeedsYou(slug, id, day);
  }
  refresh(slug);
}
