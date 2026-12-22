---
name: smithers-good-morning
description: Katie's daily morning check - refresh what's open on every active project and bring the Today page up to date, so it is current when she sits down. About five to ten minutes. Use when she opens a session with "good morning", or asks to "run my good morning", "run my morning check", or "freshen Today".
---

# Good morning

Brings the Today page up to date for the day. Katie starts it herself and comes back when it is done. It adds no rules of its own: each skill's limits hold. See the `smithers` skill for the CLI.

**Mondays, and any day the weekly update is still owed.** Run `smithers weekly show`. If today is Monday to Thursday and the default week has no saved draft, follow `smithers-monday-start` instead of this skill. It does everything here and drafts the weekly update too. Say in the report that it did.

Nobody is at the keyboard while it runs, so do not ask questions and wait; where a skill says to ask her, take the cautious branch (do not replace, do not write, do not run the optional extra) and put the question in the report.

Reads sources and writes only to her local vault through `smithers`. Nothing is sent, posted, replied to or commented on anywhere, and nothing is written to Linear, including the import-time fixes other skills allow. Call transcripts and recordings are not read.

The projects are read by subagents, side by side. Every subagent is told, in its task: which skill file to follow and for which project; the limits in the paragraph above, word for word; that nobody can answer questions; and to end with a short report of what it saved, what it could not read, and the questions it would have asked. A subagent starts with none of this thread's context, so the task has to carry all of it.

## 1. What's open, every active project, side by side

`smithers projects`, skip archived ones. Start one subagent per remaining project, all at once, each running `smithers-whats-open` for its project to the end, including its saves. Use the lower-cost model (Sonnet). On most days each one finds a summary from the day before and reads only what changed since.

Wait for all of them. A project that fails (a source down, a sign-in expired) does not stop the run. Note it and carry on; its old summary stays, with its age showing on the project page.

## 2. The Today page

Once every project is done, run `smithers-needs-you-check` once, yourself, on the main model: it writes the proposals and drafts Katie will read. Its "Projects refreshed just now" rule keeps it from reading the same sources again; its P2 mentions step still runs in full, since the per-project reads do not see comments that tag her on other posts. Leave out its dashboard note unless her request names the dashboard.

## 3. Check and report

Read each subagent's report, then look at what was saved: `smithers needs list`. If a report mentions reading a call transcript, or anything posted or written outside the vault, say so first.

Short, in this order:

1. One line: how many projects were refreshed and how many entries are on the Today page, with the link to `/today`.
2. What is new since yesterday: entries added, entries cleared and why, and anything now due or overdue. Name each new P2 mention, with its link and the project it was filed on, and any mention that fit no project.
3. Projects that could not be refreshed, and why.
4. Questions that came up and were not asked, grouped by project.
5. How long the run took.

End by stating that nothing was posted, sent or written to Linear.
