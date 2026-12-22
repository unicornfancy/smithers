import type { Project } from "@smithers/vault";

import { runAgent } from "../runner";
import type {
  AgentResult,
  AgentRuntimeOptions,
  StyleReference,
} from "../types";

export interface AnalyzeCallTranscriptInput {
  /** Full transcript text — speaker turns + timestamps as Fathom emits them. */
  transcript: string;
  /**
   * Optional — present for partner/team-call analysis where Smithers knows
   * the project. Absent for orphan recordings (e.g. internal Automattic
   * meetings the user is note-taking on); the agent then summarizes the
   * transcript without project-side context.
   */
  project?: Project;
  /** Recording ref shown to the model so it can name the call in outputs. */
  call: {
    recording_id: string;
    title?: string | null;
    recorded_at?: string | null;
    url?: string | null;
  };
  /** Optional style guide so summaries / drafts sound like the user. */
  style?: StyleReference;
  /**
   * Which note format to produce. "partner" (default) is the five-section
   * partner-call recap. "team" is for internal team calls with no project:
   * a fuller summary, a per-topic discussion breakdown, and no key quotes.
   * Team calls ignore `systemPromptOverride`, which is written for the
   * partner format.
   */
  kind?: "partner" | "team" | "scoping";
  /**
   * The agenda posted for the call, as plain text or markdown. Team calls
   * only. When present, the topic breakdown follows the agenda's items and
   * order instead of the model's own grouping.
   */
  agenda?: string;
  /**
   * One-off instructions appended to the system prompt for this run only.
   * Not persisted anywhere. Example: "focus on action items for Katie".
   */
  additionalInstructions?: string;
  /**
   * Global system-prompt override. When set, replaces the bundled default
   * entirely. Loaded from `agents.analyze_call_transcript_prompt` in
   * config.local.yaml via the /settings page. `additionalInstructions`
   * still layers on top of whatever the base prompt is.
   */
  systemPromptOverride?: string;
}

/**
 * The default system prompt as bundled. Exported so the /settings page
 * can show it (and use it as the "reset to default" target) without
 * duplicating the string in the web app.
 */
export function getDefaultAnalyzeCallTranscriptPrompt(): string {
  return SYSTEM_PROMPT;
}

export interface CallActionItem {
  /** Single-line action ("Send Loom of staging accordion blocks to Martin"). */
  text: string;
  /** When the model is sure who owns the action ("user", "partner", or a name). */
  owner?: "user" | "partner" | "team" | "unknown";
  /** Suggested priority based on urgency discussed in the call. */
  priority?: "high" | "medium" | "low";
  /** Suggested due date in YYYY-MM-DD format if a timeframe was discussed. */
  due_date?: string;
}

export interface CallFollowUp {
  /** Task-style line that names what the user is waiting on. */
  task: string;
  /** YYYY-MM-DD when the user wants a reply, when stated or implied. */
  follow_up_by?: string;
  /** One-sentence why this needs a follow-up vs. an immediate action item. */
  rationale: string;
}

export interface CallDecision {
  /** Single-sentence decision in plain English. */
  text: string;
  /** Optional one-sentence rationale or "we picked X over Y because Z". */
  context?: string;
}

export interface CallKeyQuote {
  /** Speaker name as it appeared in the transcript (or "Partner" / "User"). */
  speaker: string;
  /** Quoted text — short, paste-friendly. */
  text: string;
}

export interface CallTopic {
  /** Short topic heading ("Q1 launch calendar"). */
  title: string;
  /** What was said under this topic, one point per entry. */
  points: string[];
}

export interface AnalyzeCallTranscriptOutput {
  /** 2-3 sentence executive summary, written in the user's voice. */
  summary: string;
  /** Concrete tasks the user should add to the project's Open Items. */
  action_items: CallActionItem[];
  /** Things the user is waiting on / will need to nudge later. */
  follow_ups: CallFollowUp[];
  /** Decisions reached during the call. */
  decisions: CallDecision[];
  /** Memorable partner quotes (or notable user commitments). */
  key_quotes: CallKeyQuote[];
  /**
   * Per-topic discussion notes. Only produced for team calls
   * (`kind: "team"`); absent on partner-call analyses.
   */
  topics?: CallTopic[];
  /** First names of the people on the call. Team calls only. */
  attendees?: string[];
}

const SYSTEM_PROMPT = `You are Smithers, a personal assistant analyzing the transcript of a recorded call. The user is a Technical Account Manager (TAM) at Automattic working with WordPress.com partners. Your job is to turn the transcript into a structured summary they can paste into project notes — and into discrete, actionable items they can drop into their workflow.

Five sections:

1. summary — 2-3 sentence TL;DR, plain English, written in the user's voice. Don't editorialize; describe what happened.
2. action_items — concrete things to do. Each must be specific enough to start in 30 seconds. Owner is "user" when the user committed to doing it, "partner" when the partner committed, "team" when a teammate committed, "unknown" when not stated. Skip soft suggestions ("we should think about X") — only include real commitments. For each action item, suggest a priority (high/medium/low) based on urgency discussed in the call, and a due_date in YYYY-MM-DD format if a specific timeframe was discussed or implied (e.g. "by next Friday", "end of next week"). Leave priority and due_date absent when not determinable from the transcript.
3. follow_ups — things the user is waiting on or wants a reply about later. These differ from action_items in that the user isn't doing the work; they're tracking when to nudge. Always include a one-sentence rationale.
4. decisions — concrete decisions reached. Skip exploration / hand-waving. Include the why when stated.
5. key_quotes — 1-3 short, memorable partner statements (or notable user commitments). Skip filler.

Quality rules:
- Don't fabricate. If the call doesn't include action items, return an empty array.
- Don't double-count. If something is both an action and a follow-up, put it where it fits best (typically action when the user is doing it, follow-up when they're waiting).
- Use names from the transcript when available; otherwise "user", "partner", "team".
- Quotes must be exact words from the transcript — paraphrase elsewhere.
- For follow_up_by dates: only fill in when the partner committed to a specific date or "next week" / "by Friday" was said. Otherwise leave blank.

Always return your output as JSON matching the requested schema. No text outside the JSON.`;

const TEAM_SYSTEM_PROMPT = `You are Smithers, a personal assistant writing notes from the transcript of an internal team call. The user is a Technical Account Manager (TAM) at Automattic and was a participant in the call. The notes get posted to the team's P2 for colleagues to read, including people who missed the call, so write them as a record the whole team would be comfortable seeing, not as the user's private notes and not as a recap for a partner.

Sections:

1. attendees — first names of the people who were on the call, as they appear in the transcript, in the order they first spoke. Leave out anyone only mentioned or noted as absent.
2. summary — one or two short paragraphs (roughly 4-8 sentences). Say what the call was for, the main things covered, and where each ended up. Plain English, neutral and factual. No partner or client framing.
3. topics — the body of the notes. One entry per distinct subject the call covered, in the order it came up. Each has a short, plain title and 1-6 points (a long working session such as an AMA can run to about 12). A typical call has 3-8 topics. See "Writing points" below.
4. decisions — concrete decisions the group reached. Skip exploration. Include the why when stated.
5. action_items — real commitments only, for anyone on the call. Owner is "user" when the user committed to it, "team" when a colleague did, "unknown" when nobody took it. When the owner is "team", start the text with the person's name ("Sam: draft the rollout checklist"). List the user's own items first. Suggest priority and a due_date (YYYY-MM-DD) only when the call gave a timeframe.
6. follow_ups — only things the user personally is waiting on from someone else and will need to chase. Usually few or none on a team call. Always include a one-sentence rationale.
7. key_quotes — always return an empty array for team calls.

Writing points:
- A point is one full sentence that states something concrete: what was reported, what was proposed, what was agreed, what is still open. Name who said or owns it.
- When a point came out of someone's question, say who asked and what, then the answer ("Sam asked for direction on the booking request. It can likely be handled with the existing plugin setup rather than a new project.").
- Include the reason or timing behind a commitment when it was given ("...now, even though they won't need action until January").
- Show-and-tell and round-robin segments: one point per person who actually showed or reported something, saying what it was. People who had nothing to show are left out.
- Give a side conversation or a round of complaints about a tool one or two points, however long it ran. Keep the substance (a ruling, a fact others can use) and drop the blow-by-blow.
- The user's own contributions get the same weight as anyone else's. Refer to the user by first name, in the third person.

Leave out of topics entirely:
- Personal-life items and small talk, including personal anecdotes offered during a highlights round. Work wins and shout-outs stay.
- Scheduling and logistics: who could not attend, time zones, travel, call format, who sits on which team, what will be covered on the next call.
- Offhand examples and passing mentions of a partner or project that led nowhere.
- Anything said as a guess or from memory ("I think X has that now").
- Remarks that would read as unflattering to a colleague when posted (someone has not got to something, someone's worries or reluctance), unless it is a commitment they made.

Tone: neutral and collegial. Describe what a colleague will do in plain cooperative terms ("Sam will help with this change as needed"), never in terms that sound like enforcement or friction ("Sam will chase anyone who pushes back").

Names and terms: transcripts are speech-to-text. Fix mishearings when the intended word is clear from context ("sight" for "site", a product name split into odd syllables). Write Automattic terms the way the company does: Updateomattic, P2, Linear, Jetpack, MailPoet, WooCommerce, Pressable, Automattician. Prefer the agenda's spelling of any name it contains. When a post, pull request, issue or Slack channel is mentioned, name it specifically enough that the user can attach the link afterwards; write Slack channels as #channel-name.

Agenda: when the input includes an "Agenda" section, use it as the outline for topics.
- One topic per top-level agenda item that was actually discussed, in the order it was discussed, titled close to the agenda item's own wording (trim numbering and names of presenters).
- Sub-items of an agenda item are covered as points inside that item's topic, not as separate topics.
- Leave out agenda items that were skipped or were only a greeting or a formality. Do not add a "not covered" entry.
- A substantive discussion that fits no agenda item gets its own topic with a descriptive title, placed where it happened in the call. Do not collect these under a catch-all heading.
- The agenda is an outline, not a source of facts. Every point must come from what was said in the transcript; never restate agenda text as if it was discussed.

Quality rules:
- Don't fabricate. An empty array is the right answer when a section has nothing.
- Don't repeat the same fact across sections. A decision or action can be mentioned in its topic in passing, but the full statement belongs in its own section.
- Use people's names as they appear in the transcript. Never use "partner".
- Keep it specific: numbers, dates, names of projects and tools as said in the call.
- No editorializing and no praise for the meeting.

Always return your output as JSON matching the requested schema. No text outside the JSON.`;

const SCOPING_SYSTEM_PROMPT = `You are Smithers, a personal assistant writing notes from the transcript of a scoping call. The user is a Technical Account Manager (TAM) at Automattic working with WordPress.com partners. On a scoping call the partner describes what they want built or changed, and the two sides work out what the project covers. Your job is to capture the scope as it stood at the end of the call, so the user can write a proposal or project brief from these notes without going back to the recording.

Sections:

1. attendees — first names of the people who spoke on the call, in the order they first spoke. Leave out people who were only mentioned.
2. summary — one short paragraph (3-5 sentences): who the partner is and what they want, the rough shape of the project, and where things were left.
3. topics — the scope itself, as the sections below. Use these exact titles, in this order, and leave out any section the call gave nothing for:
   - "Background and goals" — the partner's situation today (current site, platform, tools, what is not working) and what they want the project to achieve. Include who the audience is and how they will judge success, when said.
   - "In scope" — each thing the project is expected to deliver: pages and templates, features, integrations, migrations, content work, design work, training. One point per item, with the detail given (quantities, examples, named third-party services, who supplies what).
   - "Out of scope or later phase" — anything explicitly excluded, deferred to a later phase, or that the partner will handle themselves.
   - "Timeline and budget" — dates, deadlines and what drives them (an event, a contract ending, a launch), budget figures or ranges, and how firm each one is.
   - "Technical notes and constraints" — hosting, existing plugins or custom code, data volumes, access and credentials, compliance or accessibility requirements, dependencies on third parties, and anything else that limits how the work can be done.
   - "Open questions" — what has to be answered before the scope can be fixed. Say who needs to answer it when that is clear.
4. action_items — real commitments only, each specific enough to start in 30 seconds. Owner is "user" when the user committed, "partner" when the partner did, "team" when a teammate did (start the text with their name), "unknown" when not stated. Add priority and a due_date (YYYY-MM-DD) only when the call gave a timeframe.
5. follow_ups — things the user is waiting on from the partner or anyone else (assets, access, answers, sign-off), each with a one-sentence rationale and a follow_up_by date only when one was named.
6. decisions — scope decisions actually reached on the call, with the reason when stated. A decision is also listed as a point under the section it belongs to; this is the one allowed repeat.
7. key_quotes — up to 3 short, exact partner statements that capture what they want or what worries them. Empty array if nothing stands out.

Writing scope points:
- One concrete, self-contained sentence per point. Someone who was not on the call should be able to estimate from it.
- Keep the certainty the speaker had. Distinguish what the partner asked for, what was agreed, what the user or a teammate proposed, and what was only floated ("the partner is considering…", "Sam suggested… ; not agreed"). Never turn a maybe into a requirement.
- Keep numbers, names of systems, and examples exactly as given. If two figures were mentioned, give both and say which was preferred.
- When something was discussed but left unresolved, put the settled part under its section and the unresolved part under "Open questions".
- If the partner said why they want something, include the reason: it decides trade-offs later.
- Do not estimate effort, recommend an approach, or fill gaps with what such projects usually include. An obvious missing piece (for example, nobody mentioned who provides content) belongs under "Open questions" only if someone on the call raised it.

Names and terms:
- Fix obvious speech-to-text mishearings ("sight" for "site") and use correct product spellings: WordPress.com, WooCommerce, Jetpack, Pressable, MailPoet, Gutenberg.
- Use names from the transcript; otherwise "the partner" or "the user's team".

Quality rules:
- Don't fabricate. An empty section is left out, an empty list stays empty.
- Leave out small talk and scheduling of the next call (a next call date is an action item or follow-up, not scope).
- Don't editorialize about the partner or the project.

Always return your output as JSON matching the requested schema. No text outside the JSON.`;

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    summary: {
      type: "string",
      description: "2-3 sentence TL;DR of the call.",
    },
    action_items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          owner: {
            type: "string",
            enum: ["user", "partner", "team", "unknown"],
          },
          priority: {
            type: "string",
            enum: ["high", "medium", "low"],
            description: "Urgency of the action item based on the transcript.",
          },
          due_date: {
            type: "string",
            description: "YYYY-MM-DD if a timeframe was discussed, else omit.",
          },
        },
        required: ["text", "owner"],
        additionalProperties: false,
      },
    },
    follow_ups: {
      type: "array",
      items: {
        type: "object",
        properties: {
          task: { type: "string" },
          follow_up_by: {
            type: "string",
            description: "YYYY-MM-DD or empty string.",
          },
          rationale: { type: "string" },
        },
        required: ["task", "follow_up_by", "rationale"],
        additionalProperties: false,
      },
    },
    decisions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          context: { type: "string" },
        },
        required: ["text", "context"],
        additionalProperties: false,
      },
    },
    key_quotes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          speaker: { type: "string" },
          text: { type: "string" },
        },
        required: ["speaker", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["summary", "action_items", "follow_ups", "decisions", "key_quotes"],
  additionalProperties: false,
};

const TEAM_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    ...OUTPUT_SCHEMA.properties,
    summary: {
      type: "string",
      description:
        "One or two short paragraphs covering what the call was for and where each main subject ended up.",
    },
    attendees: {
      type: "array",
      items: { type: "string" },
      description: "First names of the people on the call.",
    },
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          points: { type: "array", items: { type: "string" } },
        },
        required: ["title", "points"],
        additionalProperties: false,
      },
    },
  },
  required: [...OUTPUT_SCHEMA.required, "attendees", "topics"],
  additionalProperties: false,
};

export async function analyzeCallTranscript(
  runtime: AgentRuntimeOptions,
  input: AnalyzeCallTranscriptInput,
): Promise<AgentResult<AnalyzeCallTranscriptOutput>> {
  const isTeam = input.kind === "team";
  const isScoping = input.kind === "scoping";
  // Team and scoping calls share the richer schema (attendees + titled
  // sections of points); only the prompt decides what the sections are.
  const sectioned = isTeam || isScoping;
  const basePrompt = isScoping
    ? SCOPING_SYSTEM_PROMPT
    : isTeam
    ? TEAM_SYSTEM_PROMPT
    : input.systemPromptOverride?.trim()
      ? input.systemPromptOverride.trim()
      : SYSTEM_PROMPT;
  const system = input.additionalInstructions?.trim()
    ? `${basePrompt}\n\nAdditional instructions for this run: ${input.additionalInstructions.trim()}`
    : basePrompt;
  return runAgent(runtime, {
    agent: "analyze-call-transcript",
    system,
    user: renderUserPrompt(input),
    outputSchema: sectioned ? TEAM_OUTPUT_SCHEMA : OUTPUT_SCHEMA,
    outputName: "AnalyzeCallTranscriptOutput",
    effort: "medium",
    thinking: false,
    // Team notes carry a per-topic breakdown, so they run longer.
    maxTokens: sectioned ? 8192 : 4096,
    validate: validateOutput,
  });
}

function renderUserPrompt(input: AnalyzeCallTranscriptInput): string {
  const { project, call, transcript, style } = input;
  const agenda = input.kind === "team" ? input.agenda?.trim() : undefined;
  const lines: string[] = [];

  if (project) {
    lines.push("# Project");
    lines.push(`- Name: ${project.name}`);
    lines.push(`- Kind: ${project.kind}`);
    if (project.partner) lines.push(`- Partner: ${project.partner}`);
    lines.push("");
  }

  lines.push("# Call");
  if (call.title) lines.push(`- Title: ${call.title}`);
  if (call.recorded_at) {
    lines.push(`- Recorded: ${call.recorded_at.slice(0, 10)}`);
  }
  lines.push(`- Recording id: ${call.recording_id}`);

  if (style) {
    lines.push("");
    lines.push(`# ${style.label}`);
    lines.push(style.body.trim());
  }

  if (agenda) {
    lines.push("");
    lines.push("# Agenda");
    lines.push(agenda);
  }

  lines.push("");
  lines.push("# Transcript");
  lines.push(transcript.trim());

  lines.push("");
  lines.push(
    "Analyze the transcript above. Return JSON matching the schema. No text outside the JSON.",
  );
  return lines.join("\n");
}

function validateOutput(raw: unknown): AnalyzeCallTranscriptOutput {
  if (!raw || typeof raw !== "object") {
    throw new Error("output is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const topics = validateArray(obj["topics"], validateTopic).filter(
    (t) => t.points.length > 0,
  );
  const attendees = Array.isArray(obj["attendees"])
    ? obj["attendees"]
        .filter((n): n is string => typeof n === "string")
        .map((n) => n.trim())
        .filter(Boolean)
    : [];
  return {
    summary: requireString(obj, "summary"),
    action_items: validateArray(obj["action_items"], validateActionItem),
    follow_ups: validateArray(obj["follow_ups"], validateFollowUp),
    decisions: validateArray(obj["decisions"], validateDecision),
    key_quotes: validateArray(obj["key_quotes"], validateKeyQuote),
    ...(topics.length > 0 ? { topics } : {}),
    ...(attendees.length > 0 ? { attendees } : {}),
  };
}

function validateTopic(raw: unknown): CallTopic {
  if (!raw || typeof raw !== "object") {
    throw new Error("topic is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const title = requireString(obj, "title");
  const points = Array.isArray(obj["points"])
    ? obj["points"]
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  return { title, points };
}

function validateArray<T>(raw: unknown, validate: (v: unknown) => T): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(validate);
}

function validateActionItem(raw: unknown): CallActionItem {
  if (!raw || typeof raw !== "object") {
    throw new Error("action_item is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const text = requireString(obj, "text");
  const owner = obj["owner"];
  if (
    owner !== "user" &&
    owner !== "partner" &&
    owner !== "team" &&
    owner !== "unknown"
  ) {
    throw new Error(`owner must be user|partner|team|unknown, got ${String(owner)}`);
  }
  const priorityRaw = obj["priority"];
  const priority =
    priorityRaw === "high" || priorityRaw === "medium" || priorityRaw === "low"
      ? priorityRaw
      : undefined;
  const dueDateRaw = obj["due_date"];
  const due_date =
    typeof dueDateRaw === "string" && dueDateRaw.trim()
      ? dueDateRaw.trim()
      : undefined;
  return { text, owner, ...(priority ? { priority } : {}), ...(due_date ? { due_date } : {}) };
}

function validateFollowUp(raw: unknown): CallFollowUp {
  if (!raw || typeof raw !== "object") {
    throw new Error("follow_up is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const task = requireString(obj, "task");
  const rationale = requireString(obj, "rationale");
  const dueRaw = obj["follow_up_by"];
  const follow_up_by =
    typeof dueRaw === "string" && dueRaw.trim() ? dueRaw.trim() : undefined;
  return { task, rationale, follow_up_by };
}

function validateDecision(raw: unknown): CallDecision {
  if (!raw || typeof raw !== "object") {
    throw new Error("decision is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const text = requireString(obj, "text");
  const ctxRaw = obj["context"];
  const context =
    typeof ctxRaw === "string" && ctxRaw.trim() ? ctxRaw.trim() : undefined;
  return { text, context };
}

function validateKeyQuote(raw: unknown): CallKeyQuote {
  if (!raw || typeof raw !== "object") {
    throw new Error("key_quote is not an object");
  }
  const obj = raw as Record<string, unknown>;
  const speaker = requireString(obj, "speaker");
  const text = requireString(obj, "text");
  return { speaker, text };
}

function requireString(obj: Record<string, unknown>, key: string): string {
  const value = obj[key];
  if (typeof value !== "string") {
    throw new Error(`field "${key}" must be a string`);
  }
  return value;
}
