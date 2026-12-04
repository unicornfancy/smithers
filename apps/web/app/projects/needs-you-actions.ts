"use server";

import { revalidatePath } from "next/cache";

import { clearNeedsYou } from "@/lib/server/needs-you";

/** Clear one entry from the projects home, e.g. after answering on a call. */
export async function clearNeedsYouByHand(formData: FormData): Promise<void> {
  const slug = formData.get("slug");
  const id = formData.get("id");
  if (typeof slug !== "string" || typeof id !== "string" || !slug || !id) return;
  await clearNeedsYou(slug, id, "hand");
  revalidatePath("/projects");
}
