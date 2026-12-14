---
name: smithers-monday-start
description: Katie's Monday morning run - refresh what's open on every active project, bring the Today page up to date, and draft the weekly update so it is waiting for her review. About ten minutes. Use when asked to "run my Monday start", "freshen everything for the week", or "get Monday ready".
---

# Monday start

Runs three existing skills so that when Katie opens the Today page on Monday, every project's summary is fresh and the weekly update draft is waiting. It adds no rules of its own: each skill's limits hold. See the `smithers` skill for the CLI.

Katie starts it herself ("run my Monday start") and comes back when it is done. The whole run takes about ten minutes. Nobody is at the keyboard while it runs, so do not ask questions and wait; where a skill says to ask her, take the cautious branch (do not replace, do not write, do not run the optional extra) and put the question in the report.

Reads sources and writes only to her local vault through `smithers`. Nothing is sent, posted, replied to or commented on anywhere, and nothing is written to Linear, including the import-time fixes other skills allow. The weekly update is drafted only: step 8 of `smithers-weekly-update` (posting) is never part of this run. Call transcripts and recordings are not read.

The work is done by subagents so the projects are read side by side. Every subagent is told, in its task: which skill file to follow and for which project; the limits in the paragraph above, word for word; that nobody can answer questions; and to end with a short report of what it saved, what it could not read, and the questions it would have asked. A subagent starts with none of this thread's context, so the task has to carry all of it.

## 1. What's open, every active project, side by side

`smithers projects`, skip archived ones. Start one subagent per remaining project, all at once, each running `smithers-whats-open` for its project to the end, including its saves. Use the lower-cost model (Sonnet) for these: the work is reading and sorting, and it has matched the main model on it.

Wait for all of them. A project that fails (a source down, a sign-in expired) does not stop the run. Note it and carry on; its old summary stays, with its age showing on the project page.

## 2. The Today page and the weekly update, together

Once every project in step 1 is done, start two subagents at once, both on the main model, since both write text Katie will read or publish:

- **Needs-you check.** `smithers-needs-you-check`, once. Its proposals are built on the fresh summaries, and its "Projects refreshed just now" rule keeps it from reading the same sources again. If the weekday morning check has already run today, run it anyway: it updates entries in place and does not duplicate them. Leave out its dashboard note unless Katie's request names the dashboard.
- **Weekly update.** `smithers-weekly-update`, steps 1 to 7, for the default week (`smithers weekly show`). On a Monday that is the week just ended.
  - If the week is already saved, do not draft again and do not use `--force`. Leave what is there; if it has no thread link yet, find the thread and add it with `smithers weekly thread`.
  - The what's-open summaries from step 1 are the source for each active project's line. Per project, read only what the summary does not hold: what Katie herself did in the week.
  - Saving the draft puts "Post the Week N update to the thread" on the Today page, with the draft shown, in place of the "Draft the Week N update" reminder. Do not add or clear that entry yourself.

The two do not depend on each other. The weekly update reads entries cleared during the week, which the check does not change.

## 3. Check what came back

Before reporting, read each subagent's report and look at the result yourself: `smithers needs list` for the Today page, `smithers weekly show` for the draft. A subagent's report says what it meant to do; these show what was saved. If a report mentions reading a call transcript or anything posted or written outside the vault, say so first in the report to Katie.

## 4. Report

Short, in this order:

1. One line: how many projects were refreshed, how many entries are on the Today page, and whether the weekly draft is saved.
2. Projects that could not be refreshed, and why.
3. The weekly update's own report (its step 6), with the link to the draft.
4. Questions that came up and were not asked, grouped by project.
5. How long the run took.

End by stating that nothing was posted, sent or written to Linear.
