import type { CallType } from "@smithers/vault";

export type { CallType };

/** Note formats a call can be analysed with, in picker order. */
export const CALL_TYPE_OPTIONS: Array<{ value: CallType; label: string }> = [
  { value: "partner", label: "Partner call" },
  { value: "scoping", label: "Scoping call" },
  { value: "team", label: "Team call" },
];

export const CALL_TYPE_HINTS: Record<CallType, string> = {
  partner: "commitments: actions, follow-ups, decisions",
  scoping: "what the project covers: goals, scope, timeline, open questions",
  team: "topic-by-topic notes for the team P2",
};

/** Type a saved note was analysed with; older notes fall back on the project. */
export function resolveCallType(note: {
  call_type?: CallType;
  project_slug?: string;
}): CallType {
  return note.call_type ?? (note.project_slug ? "partner" : "team");
}
