---
name: smithers-needs-you-check
description: Re-check what is waiting on Katie across all her active Smithers projects and bring the "Needs you" list up to date. Use when asked "what needs me", "what's waiting on me", "check my reply threads", "run the needs-you check", or on the weekday morning schedule.
---

# Needs-you check

Goes through every active project, works out whether Katie owes a reply or an action, updates the "Needs you" list on the Smithers projects home, and reports. See the `smithers` skill for the CLI and for how "Needs you" entries behave.

This reads Zendesk, Linear and GitHub and writes only to her local vault through `smithers needs`, plus the one dashboard note in step 6. It never sends, posts, replies or comments anywhere. It prepares proposals for the Today page and carries none of them out.

## 1. Gather

- `smithers projects` for the list. Skip archived projects.
- `smithers project <slug>` for each one, to get `reply_thread` and the links.
- `smithers needs list` for what is open now.

## 2. Reply threads

For each project with a `reply_thread`, read the ticket's comments through the context-a8c `zendesk` provider (`get-ticket-comments`, public comments only for this decision). Long threads come in pages of 100, oldest first; follow `next_cursor` to the last page.

Decide who wrote the last public message. Go by the comment's author, not the "from" address: a cc'd person's reply can carry the requester's address. Someone on the project's `contacts` or `partner_contacts`, or anyone outside Automattic, is the partner.

- **Partner wrote last:** `smithers needs add <slug> "<one sentence on what they asked>" --kind reply-owed --since <date of that message> --url <ticket link> --source "Zendesk <id>"`. If an earlier ask on the thread is also unanswered, say so in the same sentence.
- **We wrote last:** `smithers needs clear <slug> reply-owed --note "Replied <date>"`.

Both are safe to repeat. A message she cleared by hand stays cleared until the partner writes again.

## 3. Other open items

For each open `item` entry, open its `url` if that is a place you can read (a Linear issue, a GitHub issue or pull request, a Zendesk ticket) and check whether it is settled. Settled means done, closed, answered, or handed to someone else. Clear those with `--note` saying what settled it and when. Leave everything else as it is; do not go looking for new items here, that is what `smithers-whats-open` is for.

Never clear an entry because a draft exists.

**Due days.** Pass `--due YYYY-MM-DD` on `needs add` when a source gives the day something has to be done by. Due and overdue entries, and replies owed, lead the Today page under "Do first"; everything else is grouped by project. Do not invent a due day to raise an entry.

**Hidden until a day.** Katie hides entries from the Today page with "Later". Leave `hidden_until` alone: never show a hidden entry early, and do not re-add or re-word it to bring it back. You may hide one yourself only when a source names the day it can next be acted on (the partner asked to check back mid-January), with `smithers needs hide <slug> <id> --until <day> --note "<why, with the source>"`, and you say so in the report. Never hide a reply owed or an entry with a due day.

## 4. Linear project updates due

Linear reminds a project's lead when its update is due. Those reminders are the signal; do not guess a cadence.

1. Read her Linear inbox with `get_notifications` and keep the ones with type `projectUpdatePrompt` that are not archived. The subtitle is "Project update reminder" or "Project update is overdue". One page is enough unless every entry on it is newer than a week.
2. Match each to an active Smithers project: the notification's `url` ends with the project's `linear_project_id`. A reminder for a Linear project that is not in Smithers goes in the report and nowhere else.
3. Read that project's latest updates with `get_status_updates` (`type: project`, newest first). If one was posted after the reminder, by anyone, the reminder is settled: clear any open update entry on the project with a note naming who posted and when.
4. Otherwise the update is due. Take the date of the earliest reminder since the last posted update as the due date, so "reminder" on Friday and "overdue" on Monday are one entry:

   ```
   smithers needs add <slug> "Post the Linear project update due <Mon D>." --since <that date> --due <that date> \
     --url <Linear project link> --source "Linear update reminder"
   ```

   If an open entry on the project already asks for a project update, use that entry and do not add a second. If an open update entry is left over from an earlier reminder, clear it with the note "Replaced by the <Mon D> reminder".

### Compose the update

Every due update gets an `approve` proposal with the full text, ready to post. Before writing, read:

- the project's last two Linear updates, for what was already said and how her updates on this project are shaped
- `smithers project <slug>`: the saved "what's open" summary and the open "Needs you" entries
- what happened since the last update: the reply thread, Linear issues that changed, and merged or opened pull requests and issues on the project's repo

Then write it with `my-voice`. Loading `my-voice` here is covered by Katie's standing rule to load it before writing anything she will publish; it does not need a separate yes.

The voice skill decides the update's shape: its length, how much detail it carries, and whether it links sources. Follow its guidance for Linear project updates over the general proposal rules below. Where the voice skill says nothing, write a few sentences on what moved since the last update, what is waiting and on whom, and what happens next.

Whatever the shape:

- Do not restate the previous update. If nothing moved, say so briefly; the reminder still needs an answer.
- Use plain names, not @mentions. A mention in a posted update notifies that person, and that is her call.
- Pick a health: `onTrack`, `atRisk` or `offTrack`. Keep the last update's health unless the facts changed, and say why when you change it.
- State only what a source shows. Anything you inferred, or a choice the update depends on that she has not made yet, goes at the top of the detail under "Check before approving".
- The evidence goes in "Based on", outside the text that is posted, so she can check it without it being published.

The detail file holds, in this order: "Check before approving" (only when there is something), the health with the previous one, the update text exactly as it would be posted, and "Based on" with each source read and its date. Summary: "Post a Linear project update: <the one-line gist>".

A proposal she has not answered is refreshed when the facts behind it changed since it was prepared. Leave an unchanged one alone.

## 5. Prepare a proposal for each open entry

The Today page (`/today`) shows each entry with what you would do about it, and Katie answers there. Prepare the work now so her morning is a list of answers. Pick one mode per entry:

| Mode | When | What goes in `--detail-file` |
| --- | --- | --- |
| `approve` | You can do it yourself once she says yes: a Linear target date, a Linear project update, an assignee, a label | The exact change, field by field, and the full text of anything you would post |
| `draft` | She sends it: a reply to a partner, a P2 post, a Slack message | The draft's text, written with `my-voice`. After proposing, save the same text with `smithers draft save ... --needs <id>` (below) |
| `you` | Only a person can: a decision, getting someone assigned | Who to ask or what to decide, and the one or two facts she needs for it |

```
smithers needs propose <slug> <id|reply-owed> --mode approve \
  --summary "Move the Linear target date to Jan 15 and post a project update" --detail-file <markdown>
```

Entries from step 4 already have their proposal. For a `draft` proposal, propose first, then save the draft against the entry. That puts it on the project's Drafts tab and adds a "Review draft" link to the proposal on the Today page:

```
smithers draft save <slug> --title "<project> - <what it is>" --file <markdown with the draft text> \
  --channel zendesk|p2|slack|email|linear|github --thread <url or ticket id> --needs <id>
```

Do not write the file into the vault's Drafts folder by hand. An entry whose proposal already has a `draft_id` and has not changed needs no new draft. A saved draft is never sent and never clears the entry.

Rules for proposals:

- Write the summary as the action, verb first, one sentence.
- Anything you would post (a project update, a comment) links its sources inline: the Zendesk thread behind "we followed up with the partner", the pull requests or issues it names, the staging site. A reader of the update should be able to open the evidence without asking.
- An `approve` proposal must be complete enough to carry out without another question. If it depends on something you do not know (a date, a name), make it a `you` proposal that asks for that.
- Do not re-propose an entry she skipped unless something changed since. Re-proposing with different text discards her earlier answer, so leave an unchanged proposal alone.
- Things you can settle without touching anything outside her vault, do now and clear the entry with a note saying what you did: re-reading a source, refreshing a stale summary, checking whether old open items shipped. Those appear on Today under "Done for you".
- Preparing is not doing. Nothing in `approve` mode is carried out here; that is `smithers-run-approvals`, after her yes.

## 6. Report

In the thread, lead with the count and point her to the Today page (`/today` on the Smithers server). Then one line per open entry, replies owed first and longest-waiting first: project, what is asked, days waiting, and what you proposed. Then, briefly:

- what this run added and cleared, and why
- Linear updates due: which projects have one prepared, and any reminder for a project that is not in Smithers
- active projects with no `reply_thread`, since those cannot show a reply owed
- any thread or link that could not be read

If the task prompt names a reading dashboard, add one short note there too. That dashboard is outside her machine, so keep it to project name, "reply owed" or "action", and days waiting. No people's names, no message content, no ticket links. Two or three plain sentences, and if nothing is waiting, say so in one.
