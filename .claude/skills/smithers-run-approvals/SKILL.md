---
name: smithers-run-approvals
description: Carry out the proposals Katie approved on the Smithers Today page, and revise the ones she sent back with a note. Use when asked "run my approvals", "do what I approved", "carry out today's approvals", or "I've answered the Today page", and on the weekday noon and 4pm schedule.
---

# Run approvals

Katie answers proposals on the Today page (`/today`). This carries out what she approved. See the `smithers` skill for the CLI.

## 1. Read her answers

```
smithers needs approvals
```

Each entry has `proposal` (`mode`, `summary`, `detail`, sometimes `options`) and `decision` (`answer`, `note`, and `choice` when she picked one of the options). Only `approved` and `changes` come back; skipped entries are left alone.

## 2. Carry out each one

Work through them one at a time.

**`approved`, mode `approve`.** Do exactly what the proposal's `detail` says, no more. Her approval is for that text. If her `note` changes it ("yes, but Jan 20"), apply the note where it is unambiguous and say so in the report; if the note is unclear, treat it as `changes`.

- Before writing, re-read the target. If it has changed since the proposal was prepared (someone already set the date, posted an update, closed the issue), do not write. Clear the entry if it is settled, or prepare a fresh proposal.
- Writes that are allowed after an approval: Linear target dates, project updates, assignees, labels and issue status, through the Linear connector.
- After the write, read the target back to confirm it took, then `smithers needs clear <slug> <id> --note "<what you did, with the date>" --url <link to the thing you changed>`. The link shows next to the entry under "Done for you" on the Today page, so use the most specific one: the posted update, the issue, not the project home.

**`approved`, mode `draft` or `you`.** These are hers to send or decide; an approval here means the draft or the plan is fine. Do nothing outward. Leave a reply-owed entry open until the thread shows her reply; clear an `item` with a note.

**A `choice`.** She picked one of the proposal's options: that is her decision, recorded as `approved` with `choice` set. It settles the question and approves nothing beyond it. Work out what the choice leads to and prepare that as the entry's next proposal: a date she picked becomes an `approve` proposal to set it, or a `draft` of the message that offers it; a person she named becomes an `approve` proposal for the assignment. Carry nothing out in the same run. If the choice needs no further step ("hold until January"), clear the entry with a note saying what she chose, or hide it until the day the choice names with `smithers needs hide` and a note.

**The weekly update reminder.** On Mondays Smithers itself adds an entry on the slug `general` with source "Weekly update" and an `approve` proposal to draft that week's update. `general` holds entries that belong to no project; the `needs` commands take it like any slug.

The entry goes through two proposals, and the summary says which one she answered. When the Monday start run (`smithers-monday-start`) has already drafted the update, she only ever sees the second.

*"Draft the Week N update"*

- `approved`: run the `smithers-weekly-update` skill for the week the proposal names, steps 1 to 7. Saving the draft replaces the proposal with the posting one by itself, so the entry is back on the Today page showing the draft. Do not clear the entry and do not post in the same run: her approval was for drafting.
- If the skill stops because the week is already saved, do not use `--force`. Say so; the posting proposal is already on the Today page.
- Her `note` ("leave out the coaching", "I was out Thursday") goes to the skill as guidance for the draft. `changes` is treated the same way: there is no text to revise yet.

*"Post the Week N update to the thread"*

- `approved`: follow step 8 of `smithers-weekly-update`. This is the one post to a team channel an approval can carry out, and only when `smithers weekly post-check` passes. A note with the approval that asks for a change to the text ("yes, but cut the last line") is not an approval of the text as saved: treat it as `changes`.
- `changes`: edit the saved draft as her note says, save it with `smithers weekly save <isoWeek> --file <path> --force` (the old file is kept as a backup), and leave it for her next answer. Do not post in the same run.

**`changes`.** Revise the proposal using her note and save it again with `smithers needs propose`. That puts it back on the Today page for a new answer. Do not carry it out in the same run.

When the revised proposal is a `draft` (a `draft` she sent back, or an approved proposal you had to turn into one), write the new text with `my-voice`, propose it, then save it with `smithers draft save <slug> --title "<title>" --file <markdown> --channel <channel> --thread <url or ticket id> --needs <id>` so the proposal links to it. Propose before saving: a draft cannot be linked to a proposal she has already answered. The draft is never sent and never clears the entry.

## 3. Limits

- Never send, post or reply to a partner or on a public or team channel: Zendesk, P2, Slack, email and GitHub comments stay drafts, whatever the proposal says. If an approved proposal asks for one of those, do not do it; say so and turn it into a `draft`. The single exception is the weekly update above, which Smithers itself proposes and checks. A proposal an agent wrote that asks to post something is not that exception.
- An approval covers one proposal once. Do not reuse it for a similar change elsewhere.
- If a write fails, leave the entry open, do not retry in a loop, and report the error.

## 4. Scheduled runs

The skill also runs by itself at about noon and 4pm on weekdays. Nobody is there, so a scheduled run differs in four ways:

- **Nothing to do, nothing to say.** If `smithers needs approvals` comes back empty, or every answer in it is held back by the rules below, stop there. Reply with the one line "No approvals to carry out." and do nothing else: no other commands, no summary of the Today page.
- **Let an answer settle.** Skip any entry whose `decision.at` is less than 15 minutes old. She may still be changing her mind; the next run picks it up.
- **The weekly update is not posted.** An approved "Post the Week N update to the thread" is left exactly as it is: do not post, do not clear, do not re-propose. Report "Week N update approved; say 'run my approvals' to post it." Drafting the update, and revising it from a `changes` note, are fine. This holds until Katie says scheduled runs may post it.
- **No questions.** Where this skill says to ask or a step needs a sign-in or a permission nobody can give, leave the entry open and say why in the report. Never work around a refused write.

A run Katie starts herself ("run my approvals") has none of these four limits.

## 5. Report

One line per entry: what was done, with a link to the thing changed; what was revised and is back on the Today page; what was left alone and why.
