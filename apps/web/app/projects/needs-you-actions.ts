"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  clearNeedsYou,
  decideNeedsYou,
  hideNeedsYou,
  isValidSince,
  localToday,
  setNeedsYouStep,
} from "@/lib/server/needs-you";
import { setWaitingOnStep } from "@/lib/server/waiting-on";

function refresh(slug: string): void {
  revalidatePath("/today");
  revalidatePath("/projects");
  revalidatePath(`/projects/${slug}`);
  // The sidebar counts live in the root layout.
  revalidatePath("/", "layout");
}

/**
 * The Today page names where to go once an entry is dealt with (the next
 * item in its list). Only a path on the Today page is followed.
 */
function goAfter(formData: FormData): void {
  const after = formData.get("after");
  if (typeof after === "string" && after.startsWith("/today")) redirect(after);
}

/** Clear one entry by hand, e.g. after answering on a call. */
export async function clearNeedsYouByHand(formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  await clearNeedsYou(slug, id, "hand");
  refresh(slug);
  goAfter(formData);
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
  goAfter(formData);
}

/**
 * Record that Katie picked one of a proposal's ready-made options. The
 * option is bound per button; a choice the proposal does not offer is ignored.
 */
export async function chooseNeedsYouOption(choice: string, formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id || !choice) return;
  await decideNeedsYou(slug, id, "approved", undefined, choice);
  refresh(slug);
  goAfter(formData);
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

/**
 * Put a "needs you" entry or a "waiting on others" item under a project
 * step by hand. The form's `step` is a milestone name, "__none" for
 * "Everything else", or "__auto" to let the item's link decide again.
 */
export async function moveItemToStep(formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  const kind = formData.get("kind");
  const picked = formData.get("step");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  if (typeof picked !== "string" || !picked) return;
  const step = picked === "__auto" ? null : picked === "__none" ? "" : picked;
  if (kind === "waiting") await setWaitingOnStep(slug, id, step);
  else await setNeedsYouStep(slug, id, step, "hand");
  revalidatePath(`/projects/${slug}`);
}
