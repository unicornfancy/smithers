---
name: smithers-needs-you-check
description: Re-check what is waiting on Katie across all her active Smithers projects and bring the "Needs you" list up to date. Use when asked "what needs me", "what's waiting on me", "check my reply threads", "run the needs-you check", or as part of `smithers-good-morning`.
---

# Needs-you check

Goes through every active project, works out whether Katie owes a reply or an action, updates the "Needs you" list on the Smithers projects home, and reports. See the `smithers` skill for the CLI and for how "Needs you" entries behave.

This reads Zendesk, Linear, GitHub and her WordPress.com notifications and writes only to her local vault through `smithers needs`, plus the one dashboard note in step 8. It never sends, posts, replies or comments anywhere. It prepares proposals for the Today page and carries none of them out.

## 1. Gather

- `smithers projects` for the list. Skip archived projects.
- `smithers project <slug>` for each one, to get `reply_thread` and the links.
- `smithers needs list` for what is open now.

Entries on the slug `general` belong to no project. Smithers adds the Monday weekly-update reminder there by itself. Leave them as they are: do not clear, re-propose or count them as a project.

**Projects refreshed just now.** `smithers summary list <slug>` gives the `generated_at` of each project's `whats-open` summary. When that is less than two hours old, `smithers-whats-open` has just read every source on the project and already brought its reply-owed entry and its items in line. For such a project:

- skip steps 2 and 3;
- in steps 4, 5 and 7, take what happened on the project from the summary and `smithers waiting list <slug>`, and do not read its Zendesk threads, GitHub or Slack again. Read a source only for something the summary does not hold, such as the last two Linear updates.

A project whose summary is older gets the full check. Step 6 runs in full either way: no project's summary reads her notifications.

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

## 5. Linear milestones

The project page shows a project's Linear milestones as its steps, with every open item under the step it belongs to. That only reads right when Linear is current, so check each active project that has a `linear_project_id`. Read its milestones (`get_project` with `includeMilestones`) and its issues (`list_issues` with `fields: ["title","statusType","projectMilestone","parentId","assignee","dueDate"]`).

Everything this step finds becomes a "Needs you" entry with an `approve` proposal. Nothing in Linear changes here.

**Milestones that are out of date.** File one entry per project, not one per issue, with `--url` the Linear project and `--source "Linear milestones"`. Look for:

- A milestone with no issue started or done, sitting before a milestone that is under way. Either its work happened and nobody closed the issues, or it was skipped. Say which the sources show. Propose closing its issues as Done, or as Canceled when the step never applied.
- A phase issue (the template's own issue named after the step) still in Todo while other issues in the same milestone are started. Propose moving it to In Progress.
- A milestone whose every other issue is done while its phase issue is still open. Propose closing it.
- An open top-level issue with no milestone that plainly belongs to one. Propose setting the milestone. Leave it alone when it could sit in more than one.

The proposal's detail lists each change as issue, from, to, with one line on what shows it. Summary: "Bring the Linear milestones up to date: <the gist>". When nothing is out of date, file nothing; clear an earlier entry of this kind with `--note` once its changes are made.

**Work that should be a Linear sub-issue.** Look at the project's open "Needs you" entries, `smithers waiting list <slug>`, and its open items. Some of them are pieces of the project's work that the team should be able to see in Linear and that count toward a milestone. Others are coordination. Only the first kind gets an issue.

| Becomes a sub-issue | Stays in Smithers |
| --- | --- |
| A change to the site or its content: "update the placeholder copy to better demo copy" | Setting up or holding a call |
| A piece of design, development or QA work somebody has to do | Nudging the partner, or waiting for a reply |
| Something a launch depends on that has an owner: redirects, DNS, a plugin licence | A decision only Katie makes, a project update, a date to pick |

When in doubt it stays in Smithers. Skip anything a Linear issue already covers: search the project's issues by title first.

For each one, file an entry on the project: `smithers needs add <slug> "Add a Linear sub-issue for: <the work>" --since <day the work was first named> --url <Linear project link> --source "<where it was named>" --step <milestone>`. Its `approve` proposal gives the exact issue: title, team, parent (the milestone's phase issue), milestone, assignee when a source names one, and a two or three sentence description with a link to where the work was asked for. Several for one project go in one entry, listed.

**The step on each entry.** While reading, set the step on open entries that have none and whose source makes it clear: `smithers needs step <slug> <id> --to <milestone name>`. An entry that links to a Linear issue in the project needs nothing; the page reads the step from the issue. A step Katie set by hand is kept, and the command says so. Do not guess: an entry with no clear step stays under "Everything else".

## 6. P2 mentions

A project's summary reads that project's own P2 post and nothing else, so a comment that tags Katie on any other post is seen by no other step. Her WordPress.com notifications are the one place every tag lands.

1. Read the inbox through the context-a8c `wpcom` provider: `user-notifications-inbox` with `action: "list"`, `limit: 100` and `since` 14 days back. Do not pass `type: "mention"`; that filter returns nothing. The result is large, so read the saved result file with a script and print only `type`, `time_iso`, `subject.text`, the start of `body.text` and `meta` (`blog_name`, `post_title`, `post_url`, `post_id`, `comment_id`).
2. Keep the ones that tag her: type `comment` or `automattcher` whose subject says she was mentioned. Drop likes, follows, and replies on posts where she is not named.
3. Match each to an active project, in this order: `meta.post_url` is the project's `p2_url`; the post title or comment names the project, its partner or its site; the post is about the project's kind of work and names nothing else it could belong to. When the match or the ask is not clear from the notification, read the post with `posts-text` (`site`, `ids`, `include_comments: true`). A mention that fits no project goes in the report and nowhere else. Do not guess a project to have somewhere to put it.
4. Skip a mention that is settled: she has commented under it since, or `smithers needs list <slug>` already has an entry, open or cleared, with the same comment link as its `url`. A cleared one stays cleared.
5. Skip a mention that asks nothing of her: a cc for visibility, a thank-you, an automated weekly digest. Those go in the report as one line each, so she knows they were seen.
6. File the rest:

   ```
   smithers needs add <slug> "<who> asked on P2: <one sentence on the ask>" --since <date of the comment> \
     --url <post link>#comment-<comment_id> --source "P2 <blog name>"
   ```

   Pass `--due` only when the comment names a day. The entry gets its proposal in step 7: `draft` when the answer is a P2 reply she would post, `you` when it is a decision or something to do.

Reading the inbox does not mark anything read, and nothing here does either. Never reply, like or comment.

## 7. Prepare a proposal for each open entry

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

Entries from steps 4 and 5 already have their proposal. For a `draft` proposal, propose first, then save the draft against the entry. That puts it on the project's Drafts tab and adds a "Review draft" link to the proposal on the Today page:

```
smithers draft save <slug> --title "<project> - <what it is>" --file <markdown with the draft text> \
  --channel zendesk|p2|slack|email|linear|github --thread <url or ticket id> --needs <id>
```

Do not write the file into the vault's Drafts folder by hand. An entry whose proposal already has a `draft_id` and has not changed needs no new draft. A saved draft is never sent and never clears the entry.

**Options.** When a `you` proposal comes down to a small, closed set of answers, add them so she can pick one with a click:

```
smithers needs propose <slug> <id> --mode you --summary "Pick a day for the training" \
  --detail-file <markdown> --options "Tue Jan 12|Wed Jan 13|Tue Jan 19"
```

- Two to five options, each a complete answer in a few words (60 characters at most), in the order she would read them.
- Only choices the sources support: dates that are really free, the people who could really own it, the two paths the detail already lays out. Never pad the list, and never add an option you could not act on.
- The detail still carries the facts she needs to choose. The options are the answers, not the explanation.
- She can always answer "Something else" with a note, so do not add a catch-all option.
- No options for an open question (a date with no candidates, a name you do not have), or on `approve` and `draft` proposals.
- Changing the options is a changed proposal: it drops an earlier answer, like changing the text.

Rules for proposals:

- Write the summary as the action, verb first, one sentence.
- Anything you would post (a project update, a comment) links its sources inline: the Zendesk thread behind "we followed up with the partner", the pull requests or issues it names, the staging site. A reader of the update should be able to open the evidence without asking.
- An `approve` proposal must be complete enough to carry out without another question. If it depends on something you do not know (a date, a name), make it a `you` proposal that asks for that.
- Do not re-propose an entry she skipped unless something changed since. Re-proposing with different text discards her earlier answer, so leave an unchanged proposal alone.
- Things you can settle without touching anything outside her vault, do now and clear the entry with a note saying what you did: re-reading a source, refreshing a stale summary, checking whether old open items shipped. Those appear on Today under "Done for you".
- Preparing is not doing. Nothing in `approve` mode is carried out here; that is `smithers-run-approvals`, after her yes.

## 8. Report

In the thread, lead with the count and point her to the Today page (`/today` on the Smithers server). Then one line per open entry, replies owed first and longest-waiting first: project, what is asked, days waiting, and what you proposed. Then, briefly:

- what this run added and cleared, and why
- Linear updates due: which projects have one prepared, and any reminder for a project that is not in Smithers
- Linear milestones: which projects have changes or new sub-issues proposed, and any project with no milestones at all
- P2 mentions: which were filed and on which project, which asked nothing of her, and any that fit no project, each with its link
- active projects with no `reply_thread`, since those cannot show a reply owed
- any thread or link that could not be read

If the task prompt names a reading dashboard, add one short note there too. That dashboard is outside her machine, so keep it to project name, "reply owed" or "action", and days waiting. No people's names, no message content, no ticket links. Two or three plain sentences, and if nothing is waiting, say so in one.
