// Public types for the Linear GraphQL client.

export interface LinearProject {
  id: string;
  name: string;
  state: { name: string; type: string };
  health: string;
  progress: number;
  startDate: string | null;
  targetDate: string | null;
  lead: { name: string; displayName: string } | null;
  url: string;
  updatedAt: string;
}

export interface LinearIssue {
  identifier: string;
  title: string;
  priority: number;
  state: { name: string; type: string };
  team: { key: string };
  assignee: { name: string; displayName: string } | null;
  dueDate: string | null;
  updatedAt: string;
  url: string;
}

/** A project milestone: one step on the project page. */
export interface LinearMilestone {
  id: string;
  name: string;
  /** Linear's own order; lower comes first. */
  sortOrder: number;
  /** YYYY-MM-DD, when the milestone has a date. */
  targetDate: string | null;
  /** 0 to 100, as Linear's API reports it. It can lag behind the issues. */
  progress: number;
  /** Linear's own reading: "done", "next", "unstarted", "overdue". */
  status: string;
}

/** An issue as the project page needs it: with its milestone and parent. */
export interface LinearPlanIssue extends LinearIssue {
  createdAt: string;
  startedAt: string | null;
  /** Set on issues Linear has archived, which are read so finished steps can be told apart. */
  archivedAt: string | null;
  milestoneId: string | null;
  parentIdentifier: string | null;
}

/** Everything the project page's steps are built from, in one read. */
export interface LinearProjectPlan {
  milestones: LinearMilestone[];
  /** Every issue in the project, sub-issues and archived ones included. */
  issues: LinearPlanIssue[];
}

export interface LinearProjectUpdate {
  createdAt: string;
  body: string;
  health: string;
  /** Null when authored by an integration or a deleted account. */
  user: { displayName: string } | null;
}

export interface LinearIssueDetail {
  identifier: string;
  title: string;
  description: string | null;
  state: { name: string; type: string };
  assignee: { name: string; displayName: string } | null;
  comments: Array<{
    body: string;
    createdAt: string;
    /** Null for bot/integration comments and deleted accounts. */
    user: { displayName: string } | null;
  }>;
  url: string;
  dueDate: string | null;
  updatedAt: string;
}

/** Lightweight project shape used by the onboarding picker. */
export interface LinearProjectSummary {
  id: string;
  slugId: string;
  name: string;
  description: string | null;
  state: string;
  progress: number;
  lead: { name: string } | null;
  members: Array<{ name: string }>;
}

export interface LinearClient {
  getProject(projectId: string): Promise<LinearProject | null>;
  getProjectIssues(projectId: string): Promise<LinearIssue[]>;
  getProjectUpdates(projectId: string): Promise<LinearProjectUpdate[]>;
  /**
   * The project's milestones in Linear's order, and all of its issues.
   * Null when Linear could not be read, so a caller can tell that apart
   * from a project that has no milestones.
   */
  getProjectPlan(projectId: string): Promise<LinearProjectPlan | null>;
  getIssue(identifier: string): Promise<LinearIssueDetail | null>;
  getSubtasks(issueId: string): Promise<LinearIssue[]>;
  /** Projects where the viewer is lead or a member; defaults to active states. */
  listMyProjects(args?: {
    states?: string[];
  }): Promise<LinearProjectSummary[]>;
  /**
   * Resolve a Linear URL (issue or project) into a flattened text block
   * for use as draft-agent context. Returns null when the URL doesn't
   * parse or the upstream call fails. Supports:
   *   - https://linear.app/<workspace>/issue/<TEAM>-<NUM>[/<slug>]
   *   - https://linear.app/<workspace>/project/<slug-with-id>
   */
  resolveLinearUrl(url: string): Promise<{
    type: "linear-issue" | "linear-project";
    label: string;
    body: string;
  } | null>;

  /**
   * Check whether the authenticated viewer has commented on a Linear
   * issue since the given timestamp. Used by /today's "Pings to action"
   * panel to grey out issues you've already replied to. Returns false
   * on parse / fetch / auth failure.
   */
  checkIssueActioned(url: string, sinceTs: string): Promise<boolean>;
}
