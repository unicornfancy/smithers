---
name: smithers-project-thread
description: Run a working conversation about one of Katie's projects - open it from Smithers, work through what is open with her, and save what was decided back to Smithers before the thread ends. Use when asked "let's work on <project>", "let's talk through <project>", "open a project thread for <partner>", "pick <project> back up", or when a new thread starts with a project name and no other task.
---

# Project thread

One thread, one project. The thread is disposable: Smithers holds the project's context, so a new thread can always pick up from the project page. This skill says how to open, how to work, and what to save before stopping. See the `smithers` skill for the CLI.

## 1. Open

1. Find the project (`smithers projects <query>`), then read it: `smithers project <slug>`.
2. Read what Smithers already knows, newest first: `smithers summary list <slug>` (the `whats-open` summary and the `thread-notes` log from earlier threads), `smithers needs list <slug>`, `smithers draft list <slug>`, and `smithers followup list` for this project.
3. If the `whats-open` summary is more than 5 days old or missing, ask Katie whether to run `smithers-whats-open` first. If the registry is thin (no contacts, no reply thread), ask whether to run `smithers-onboard-project`.
4. If the project has a `reply_thread`, read the ticket's latest public comments so you know who wrote last.

Then open with a short brief, not a dump: where the project stands in two sentences, what is waiting on her, what changed since the last thread's notes, and what you suggest working on first.

## 2. Work

- Stay on this project. Something about another project gets a one-line note for her to carry to that project's thread; do not start working on it here.
- Record facts as you find them, following "The registry" in the `smithers` skill: systems of record are saved straight away, inferred people and conflicts are asked first.
- When she tells you something is done (she sent the invite, replied on the thread, had the call), find the evidence, then clear the matching "Needs you" entry with a note and the most specific link.
- Anything she will send is a draft written with `my-voice` and saved with `smithers draft save`. Anything you could do yourself after her yes (a Linear date, a Linear project update) is a proposal: `smithers needs propose ... --mode approve` with the full text. She can answer in the thread or on the Today page; a yes in the thread counts for that one change.
- When an open task has a skill that covers it (`create-brief`, `linear-project-update`, `smithers-whats-open`, Kosh in `smithers`), name the skill and ask whether to run it. Ask; do not run it unprompted.
- Call material: saved call notes only, read with `smithers calls show` and never from the files in `Call Notes/`, which also hold the transcript. Never a raw transcript or recording (see "Not here yet" in the `smithers` skill).

## 3. Save before the thread ends

Do this when she says she is done, and also whenever a real decision lands, so nothing depends on the thread surviving.

1. **Needs you**: every new ask is added, every settled one is cleared with a note.
2. **Follow-ups**: anything promised for a later date (`smithers followup add`). Tell her the date you picked.
3. **Thread notes**: the project's running log. `smithers summary save <slug> thread-notes --title "Thread notes" --file <markdown>`. Saving replaces the whole note, so read the current one first and write back the full text with the new entry on top:

   ```
   ## 2026-12-10
   - Decided: hosting stays on the page builder; redirect from the main site.
   - Done: kickoff invite sent for Dec 12 (link).
   - Open: waiting on design for the revised hero.
   - Context worth keeping: the requester edits the page weekly, so anything that slows edits is a blocker.
   ```

   Keep entries to decisions, what was done, what is open, and context a fresh thread could not get from the sources. Link the evidence. Drop entries older than about three months into a single "Earlier" paragraph.
4. **What's open**: if the picture changed, ask whether to refresh it with `smithers-whats-open`.

Close with one short list: what was saved, what is on Today for her answer, and what is still open.

## 4. Pass on what should change in the skills

When something in the thread shows a skill is wrong, missing a step, or made her repeat herself, add a dated line to `Smithers Skill Learnings.md` at the top level of her vault: which skill, what happened, and what you would change. Do not edit the skill from a project thread; the Smithers thread reads that file and makes the change. Mention the line in your closing list.
