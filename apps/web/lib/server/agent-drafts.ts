import "server-only";

import type { Draft } from "@smithers/vault";

import { encodeDraftIdForUrl } from "@/lib/draft-id-url";

export const DRAFT_CHANNELS = ["zendesk", "p2", "slack", "email", "linear", "github"] as const;

/** Path of a draft's editor page. The id is encoded the way `/drafts/[id]` expects. */
export function draftPagePath(draftId: string): string {
  return `/drafts/${encodeDraftIdForUrl(draftId)}`;
}

/** A draft as the agent CLI lists it: where it is and what it is for, without the text. */
export function draftRow(d: Draft) {
  return {
    draft_id: d.draft_id,
    title: d.title,
    project_slug: d.project_slug ?? null,
    state: d.state,
    channel: d.channel ?? null,
    thread: d.thread ?? null,
    file: d.relative_path,
    original: d.original_path ? "Drafts/Originals/" + d.original_path.split("/").pop() : null,
    modified_at: d.modified_at,
    page: draftPagePath(d.draft_id),
  };
}
