import type { LinearMilestone, LinearPlanIssue, LinearProjectPlan } from "@smithers/mcp-client";

/**
 * The project page's "path": a project's Linear milestones as steps, with
 * everything open sorted under the step it belongs to.
 *
 * Three kinds of item land in a step:
 * - a Linear issue, by its milestone (a sub-issue takes its parent's);
 * - a "needs you" entry, by the step set on it, or by the Linear issue it
 *   links to;
 * - something another person owes, by the step set on it.
 *
 * Nothing is dropped: an item with no step goes in `other`.
 */

/** The fields of a "needs you" entry the builder reads. */
export interface PathNeedsInput {
  id: string;
  text: string;
  url?: string;
  since: string;
  step?: string;
  step_by?: "agent" | "hand";
}

/** The fields of a "waiting on others" item the builder reads. */
export interface PathWaitingInput {
  id: string;
  text: string;
  owner: string;
  since?: string;
  url?: string;
  source?: string;
  step?: string;
  step_by?: "agent" | "hand";
}

export type PathItem<N extends PathNeedsInput = PathNeedsInput> =
  | {
      kind: "issue";
      key: string;
      who: string;
      mine: boolean;
      text: string;
      url: string;
      /** YYYY-MM-DD: when it was started, or created if never started. */
      since: string;
      due: string | null;
      identifier: string;
      stateName: string;
      started: boolean;
      /** Open sub-issues that someone has, is working on or has a date for. */
      children: Array<PathItem<N> & { kind: "issue" }>;
      /** Titles of open sub-issues nobody has picked up. */
      idleChildren: string[];
    }
  | { kind: "needs"; key: string; who: "You"; mine: true; since: string; entry: N; placedBy: Placed }
  | {
      kind: "waiting";
      key: string;
      who: string;
      mine: false;
      since: string | null;
      item: PathWaitingInput;
      placedBy: Placed;
    };

/** How a movable item got its step: by hand, by an agent, by its Linear link, or not at all. */
export type Placed = "hand" | "agent" | "link" | "none";

export type StepStatus = "done" | "active" | "todo";

export interface PathStep<N extends PathNeedsInput = PathNeedsInput> {
  id: string;
  name: string;
  status: StepStatus;
  /** 0 to 100, as Linear reports it. */
  progress: number;
  targetDate: string | null;
  items: Array<PathItem<N>>;
  /** Titles of open issues in the step that nobody has picked up. */
  idle: string[];
}

export interface ProjectPath<N extends PathNeedsInput = PathNeedsInput> {
  /** "steps" when the project has milestones; "owners" when it has none or Linear could not be read. */
  mode: "steps" | "owners";
  /** Steps to show in full, in Linear's order. */
  steps: Array<PathStep<N>>;
  /** Finished steps with nothing open under them, folded into one line. */
  doneSteps: string[];
  /**
   * Steps Linear shows as not started although a later step is under way,
   * and with nothing open under them. Folded into one line as a prompt to
   * tidy Linear.
   */
  unmarkedSteps: string[];
  /** Items with no step. In "owners" mode, every item. */
  other: Array<PathItem<N>>;
  /** Every step name, for the "Move to step" control. */
  stepNames: string[];
}

const OPEN = (issue: LinearPlanIssue) =>
  !issue.archivedAt && issue.state.type !== "completed" && issue.state.type !== "canceled";

const STARTED = (issue: LinearPlanIssue) => issue.state.type === "started";

/** Someone has it, is working on it, or it has a date: worth a row of its own. */
const LIVE = (issue: LinearPlanIssue) => Boolean(issue.assignee) || STARTED(issue) || Boolean(issue.dueDate);

function personName(assignee: LinearPlanIssue["assignee"]): string {
  if (!assignee) return "No owner";
  const name = assignee.name?.trim() || assignee.displayName?.trim() || "";
  // Some accounts carry an email address as their name.
  const at = name.indexOf("@");
  if (at > 0) {
    return name
      .slice(0, at)
      .split(/[._]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }
  return name || "No owner";
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** The issue identifier in a Linear issue link, e.g. "ABC-12". */
export function linearIssueIdInUrl(url: string | undefined): string | null {
  if (!url) return null;
  const match = /linear\.app\/[^/]+\/issue\/([A-Za-z0-9]+-\d+)/.exec(url);
  return match?.[1]?.toUpperCase() ?? null;
}

/**
 * A step's status, worked out from its issues: Linear's own progress
 * figure can lag behind them. A step with no issues at all falls back to
 * what Linear reports.
 */
function stepStatus(milestone: LinearMilestone, issues: LinearPlanIssue[]): StepStatus {
  const counted = issues.filter((i) => i.state.type !== "canceled");
  if (counted.length === 0) {
    if (milestone.status === "done" || milestone.progress >= 100) return "done";
    return milestone.progress > 0 ? "active" : "todo";
  }
  if (counted.every((i) => i.state.type === "completed")) return "done";
  if (counted.some((i) => STARTED(i) || i.state.type === "completed")) return "active";
  return "todo";
}

export function buildProjectPath<N extends PathNeedsInput>(input: {
  plan: LinearProjectPlan | null;
  needs: N[];
  waiting: PathWaitingInput[];
  /** Katie's name as Linear shows it, to mark her own issues. */
  myName: string;
}): ProjectPath<N> {
  const { plan, needs, waiting, myName } = input;
  const milestones = plan?.milestones ?? [];
  const issues = plan?.issues ?? [];
  const byIdentifier = new Map(issues.map((i) => [i.identifier.toUpperCase(), i]));

  /** An issue's milestone, or the nearest ancestor's that has one. */
  const milestoneOf = (issue: LinearPlanIssue): string | null => {
    let current: LinearPlanIssue | undefined = issue;
    for (let depth = 0; current && depth < 6; depth += 1) {
      if (current.milestoneId) return current.milestoneId;
      current = current.parentIdentifier
        ? byIdentifier.get(current.parentIdentifier.toUpperCase())
        : undefined;
    }
    return null;
  };

  const childrenOf = new Map<string, LinearPlanIssue[]>();
  for (const issue of issues) {
    if (!issue.parentIdentifier || !byIdentifier.has(issue.parentIdentifier.toUpperCase())) continue;
    const list = childrenOf.get(issue.parentIdentifier) ?? [];
    list.push(issue);
    childrenOf.set(issue.parentIdentifier, list);
  }
  const isRoot = (issue: LinearPlanIssue) =>
    !issue.parentIdentifier || !byIdentifier.has(issue.parentIdentifier.toUpperCase());

  const toIssueItem = (issue: LinearPlanIssue): PathItem<N> & { kind: "issue" } => {
    const openChildren = (childrenOf.get(issue.identifier) ?? []).filter(OPEN);
    const name = personName(issue.assignee);
    const mine = Boolean(myName) && sameName(name, myName);
    return {
      kind: "issue",
      key: `issue:${issue.identifier}`,
      who: mine ? "You" : name,
      mine,
      text: issue.title,
      url: issue.url,
      since: (issue.startedAt ?? issue.createdAt).slice(0, 10),
      due: issue.dueDate,
      identifier: issue.identifier,
      stateName: issue.state.name,
      started: STARTED(issue),
      children: openChildren.filter(LIVE).map(toIssueItem),
      idleChildren: openChildren.filter((c) => !LIVE(c)).map((c) => c.title),
    };
  };

  const nameToId = new Map(milestones.map((m) => [m.name.trim().toLowerCase(), m.id]));
  const stepIdForName = (name: string | undefined): string | null =>
    name ? (nameToId.get(name.trim().toLowerCase()) ?? null) : null;

  /** Where a movable item goes: a milestone id, or null for "Everything else". */
  const place = (
    step: string | undefined,
    stepBy: "agent" | "hand" | undefined,
    url: string | undefined,
  ): { stepId: string | null; placedBy: Placed } => {
    if (step !== undefined && stepBy === "hand") {
      return { stepId: stepIdForName(step), placedBy: "hand" };
    }
    const linked = byIdentifier.get(linearIssueIdInUrl(url) ?? "");
    const linkedStep = linked ? milestoneOf(linked) : null;
    if (linkedStep) return { stepId: linkedStep, placedBy: "link" };
    if (step !== undefined) return { stepId: stepIdForName(step), placedBy: "agent" };
    return { stepId: null, placedBy: "none" };
  };

  const itemsByStep = new Map<string, Array<PathItem<N>>>();
  const other: Array<PathItem<N>> = [];
  const put = (stepId: string | null, item: PathItem<N>) => {
    if (!stepId) {
      other.push(item);
      return;
    }
    const list = itemsByStep.get(stepId) ?? [];
    list.push(item);
    itemsByStep.set(stepId, list);
  };

  // Katie's own items lead each step, longest-waiting first.
  for (const entry of [...needs].sort((a, b) => a.since.localeCompare(b.since))) {
    const { stepId, placedBy } = place(entry.step, entry.step_by, entry.url);
    put(stepId, {
      kind: "needs",
      key: `needs:${entry.id}`,
      who: "You",
      mine: true,
      since: entry.since,
      entry,
      placedBy,
    });
  }

  const idleByStep = new Map<string, string[]>();
  const openRoots = issues.filter((i) => isRoot(i) && OPEN(i));
  for (const issue of openRoots) {
    const stepId = milestoneOf(issue);
    const hasLiveChild = (childrenOf.get(issue.identifier) ?? []).some((c) => OPEN(c) && LIVE(c));
    if (stepId && !LIVE(issue) && !hasLiveChild) {
      const list = idleByStep.get(stepId) ?? [];
      list.push(issue.title);
      idleByStep.set(stepId, list);
      continue;
    }
    put(stepId, toIssueItem(issue));
  }

  for (const item of [...waiting].sort((a, b) => (a.since ?? "9999").localeCompare(b.since ?? "9999"))) {
    const { stepId, placedBy } = place(item.step, item.step_by, item.url);
    put(stepId, {
      kind: "waiting",
      key: `waiting:${item.id}`,
      who: item.owner,
      mine: false,
      since: item.since ?? null,
      item,
      placedBy,
    });
  }

  if (milestones.length === 0) {
    return { mode: "owners", steps: [], doneSteps: [], unmarkedSteps: [], other, stepNames: [] };
  }

  const all: Array<PathStep<N>> = milestones.map((m) => ({
    id: m.id,
    name: m.name,
    status: stepStatus(
      m,
      issues.filter((i) => milestoneOf(i) === m.id),
    ),
    progress: m.progress,
    targetDate: m.targetDate,
    items: itemsByStep.get(m.id) ?? [],
    idle: idleByStep.get(m.id) ?? [],
  }));

  let lastUnderWay = -1;
  all.forEach((step, i) => {
    if (step.status !== "todo") lastUnderWay = i;
  });

  const steps: Array<PathStep<N>> = [];
  const doneSteps: string[] = [];
  const unmarkedSteps: string[] = [];
  all.forEach((step, i) => {
    if (step.items.length === 0 && step.status === "done") doneSteps.push(step.name);
    else if (step.items.length === 0 && step.status === "todo" && i < lastUnderWay) {
      unmarkedSteps.push(step.name);
    } else steps.push(step);
  });

  return {
    mode: "steps",
    steps,
    doneSteps,
    unmarkedSteps,
    other,
    stepNames: milestones.map((m) => m.name),
  };
}

/** Group items by who has them, Katie first, then the longest list. Used when a project has no steps. */
export function groupByOwner<N extends PathNeedsInput>(
  items: Array<PathItem<N>>,
): Array<{ who: string; items: Array<PathItem<N>> }> {
  const groups = new Map<string, Array<PathItem<N>>>();
  for (const item of items) {
    const list = groups.get(item.who) ?? [];
    list.push(item);
    groups.set(item.who, list);
  }
  return [...groups.entries()]
    .map(([who, list]) => ({ who, items: list }))
    .sort((a, b) => {
      if (a.who === "You") return -1;
      if (b.who === "You") return 1;
      return b.items.length - a.items.length || a.who.localeCompare(b.who);
    });
}
