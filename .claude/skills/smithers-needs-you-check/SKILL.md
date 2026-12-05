---
name: smithers-needs-you-check
description: Re-check what is waiting on Katie across all her active Smithers projects and bring the "Needs you" list up to date. Use when asked "what needs me", "what's waiting on me", "check my reply threads", "run the needs-you check", or on the weekday morning schedule.
---

# Needs-you check

Goes through every active project, works out whether Katie owes a reply or an action, updates the "Needs you" list on the Smithers projects home, and reports. See the `smithers` skill for the CLI and for how "Needs you" entries behave.

This reads Zendesk, Linear and GitHub and writes only to her local vault through `smithers needs`, plus the one dashboard note in step 5. It never sends, posts, replies or comments anywhere. It prepares proposals for the Today page and carries none of them out.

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

## 4. Prepare a proposal for each open entry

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

For a `draft` proposal, propose first, then save the draft against the entry. That puts it on the project's Drafts tab and adds a "Review draft" link to the proposal on the Today page:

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

## 5. Report

In the thread, lead with the count and point her to the Today page (`/today` on the Smithers server). Then one line per open entry, replies owed first and longest-waiting first: project, what is asked, days waiting, and what you proposed. Then, briefly:

- what this run added and cleared, and why
- active projects with no `reply_thread`, since those cannot show a reply owed
- any thread or link that could not be read

If the task prompt names a reading dashboard, add one short note there too. That dashboard is outside her machine, so keep it to project name, "reply owed" or "action", and days waiting. No people's names, no message content, no ticket links. Two or three plain sentences, and if nothing is waiting, say so in one.
