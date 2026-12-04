---
name: smithers-needs-you-check
description: Re-check what is waiting on Katie across all her active Smithers projects and bring the "Needs you" list up to date. Use when asked "what needs me", "what's waiting on me", "check my reply threads", "run the needs-you check", or on the weekday morning schedule.
---

# Needs-you check

Goes through every active project, works out whether Katie owes a reply or an action, updates the "Needs you" list on the Smithers projects home, and reports. See the `smithers` skill for the CLI and for how "Needs you" entries behave.

This reads Zendesk, Linear and GitHub and writes only to her local vault through `smithers needs`, plus the one dashboard note in step 5. It never sends, posts, replies or comments anywhere, and never runs another skill without her say-so.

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

## 4. Match skills

For each entry still open, check whether a skill in the session covers the work (`my-voice` for a reply she will send, `smithers-whats-open` when the project's summary is more than 5 days old, the Hive Mind skills for briefs, project updates and launch posts). Name the skill next to the item and ask whether to run it. Do not run it.

## 5. Report

In the thread, lead with the count, then one line per open entry, replies owed first and longest-waiting first: project, what is asked, days waiting, link, and the skill that fits if there is one. Then, briefly:

- what this run added and cleared, and why
- active projects with no `reply_thread`, since those cannot show a reply owed
- any thread or link that could not be read

If the task prompt names a reading dashboard, add one short note there too. That dashboard is outside her machine, so keep it to project name, "reply owed" or "action", and days waiting. No people's names, no message content, no ticket links. Two or three plain sentences, and if nothing is waiting, say so in one.
