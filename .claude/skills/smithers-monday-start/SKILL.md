---
name: smithers-monday-start
description: Katie's Monday morning run - refresh what's open on every active project, bring the Today page up to date, then draft the weekly update so it is waiting for her review. Use on the Monday morning schedule, or when asked to "run my Monday start", "freshen everything for the week", or "get Monday ready".
---

# Monday start

Runs three existing skills in order so that when Katie opens the Today page on Monday, every project's summary is fresh and the weekly update draft is waiting. It adds no rules of its own: each skill's limits hold. See the `smithers` skill for the CLI.

Nobody is at the keyboard on a scheduled run. Do not ask questions and wait; where a skill says to ask her, take the cautious branch (do not replace, do not write, do not run the optional extra) and put the question in the report.

Reads sources and writes only to her local vault through `smithers`. Nothing is sent, posted, replied to or commented on anywhere, and nothing is written to Linear, including the import-time fixes other skills allow. The weekly update is drafted only: step 8 of `smithers-weekly-update` (posting) is never part of this run. Call transcripts and recordings are not read.

## 1. What's open, every active project

`smithers projects`, skip archived ones. For each remaining project, run `smithers-whats-open` to the end, including its save. Go one project at a time and finish each before the next.

A project that fails (a source down, a sign-in expired) does not stop the run. Note it and carry on; its old summary stays, with its age showing on the project page.

## 2. Bring the Today page up to date

Run `smithers-needs-you-check` once, after every project in step 1 is done, so its proposals are built on the fresh summaries. It already covers reply threads, open items, Linear updates due and milestones.

If the weekday morning check has already run today, run it again anyway: it updates entries in place and does not duplicate them.

## 3. Draft the weekly update

Run `smithers-weekly-update`, steps 1 to 7, for the default week (`smithers weekly show`). On a Monday that is the week just ended.

- If the week is already saved, do not draft again and do not use `--force`. Leave what is there; if it has no thread link yet, find the thread and add it with `smithers weekly thread`.
- Use what step 1 learned. The what's-open summaries are the source for "This Week".
- Saving the draft puts "Post the Week N update to the thread" on the Today page, with the draft shown, in place of the "Draft the Week N update" reminder. Do not add or clear that entry yourself.

## 4. Report

Short, in this order:

1. One line: how many projects were refreshed, how many entries are on the Today page, and whether the weekly draft is saved.
2. Projects that could not be refreshed, and why.
3. The weekly update's own report (its step 6), with the link to the draft.
4. Questions that came up and were not asked.

End by stating that nothing was posted, sent or written to Linear.
