---
name: smithers-whats-open
description: Produce and save a "what's open" summary for one of Katie's projects, pulled from every source on the project. Use when asked "what's open on <project>", "where does <project> stand", "catch me up on <project>", or "refresh what's open on <project>".
---

# What's open on a project

Reads every source linked to the project, tells Katie what is open, and saves the answer so the Smithers project page shows it with its age (green to 5 days, yellow 6 to 14, red from 15). See the `smithers` skill for the CLI basics. Everything here is read-only except the final save, which writes only to her local vault.

## 1. Read every source

Start with `smithers project <slug>`, then read each of these that the project has:

- **GitHub** (`github_repo`): open issues with comments, open PRs, and the last few merged PRs. Read the threads, not only the titles; later comments often say which checklist items are really still open.
- **Linear** (`linear_project_id`): the project with `get_project` and `includeMilestones`, its latest updates, and its open issues. Read the comments on any issue that carries a date or is blocked.
- **Zendesk** (`zendesk_tickets`): `get-ticket-comments` with `includePrivate: true` through the context-a8c `zendesk` provider. Long threads come in pages of 100, oldest first, so follow `next_cursor` to the end; the newest messages are on the last page.
- **Smithers**: the open items in the project body and `smithers followup list` filtered to this project.

If a source cannot be read, carry on and say so in the summary rather than leaving it out silently.

## 2. Write it

Lead with one or two sentences on where the project stands. Then group by who has the next move, in this order, leaving out empty groups:

1. Needs you
2. Waiting on partner
3. Waiting on dev
4. Waiting on design
5. Housekeeping

One line per item: what it is, where it lives (linked), and how long it has been waiting. Call out anything with no owner and any partner message with no reply. Keep partner contact details out beyond a first name.

## 3. Save it and answer

Write the markdown to a file in the scratchpad, then:

```
smithers summary save <slug> whats-open --file <path> --title "What's open" \
  --sources "GitHub issues and PRs,Linear project and issues,Zendesk <id>,Smithers open items and follow-ups"
```

List only the sources actually read. Saving replaces the previous "what's open" for that project.

The first sentence of the summary is the headline on the project page, in large type. Write it as one plain sentence on where the project stands, with no link in it.

**Save what other people owe as a list too.** The project page sorts open items under the project's steps, which are its Linear milestones, and it cannot do that from prose. Write every line under "Waiting on partner", "Waiting on dev" and "Waiting on design" to a JSON file and save it:

```
[
  { "text": "Approve the season page copy", "owner": "Partner", "since": "2026-01-06",
    "url": "<link>", "source": "Zendesk 123", "step": "Content" }
]
```

```
smithers waiting save <slug> --file <path>
```

- `owner` is a person's first name when one person has it, otherwise "Partner", "Design" or "Dev".
- `step` is the name of the Linear milestone the item belongs to, exactly as Linear spells it. Set it only when the source makes it clear. Leave it out otherwise and the item shows under "Everything else". An item that links to a Linear issue in the project needs no step; the page reads it from the issue.
- Leave out anything that is already a Linear issue in the project. The page lists those itself.
- Saving replaces the list. Save an empty list (`[]`) when nobody else owes anything. A step Katie set by hand on the page is kept as long as the item's text is unchanged, so do not reword an item that has not changed.

Housekeeping lines stay in the markdown only.

Then bring the project's entries on the cross-project "Needs you" list in line with what you just wrote (commands are under "Needs you" in the `smithers` skill):

1. **Reply owed.** If the project has a `reply_thread`, update the entry from its last public message: `smithers needs add --kind reply-owed`, or `smithers needs clear <slug> reply-owed` when we wrote last.
2. **Look at what is already there.** `smithers needs list <slug>` shows the project's open and cleared entries.
3. **Close what is resolved.** For each open `item` entry that the sources now show as done or no longer hers, `smithers needs clear <slug> <id> --note "<what settled it, with the date>"`. A draft waiting to be sent does not settle anything.
4. **File what is new.** For each line under "Needs you" in the summary that no open entry already covers, `smithers needs add <slug> "<one sentence>" --since <date> --url <link> --source "<label>"`, with `--step <milestone name>` when the source makes the step clear. `--since` is the day the ask reached her (the comment, the assignment, the message), not today. `--url` is the one place she would go to act on it.

Two things keep the list honest across refreshes:

- An entry is matched by its exact text. When an open entry already covers an item, leave it alone; do not add a reworded copy.
- If Katie cleared an entry by hand and nothing has happened on it since, leave it cleared and keep the item out of "Needs you" in the summary. Bring it back only when there is something new, and say what changed in the new entry's sentence.

Give Katie the same content in the reply, leading with "Needs you", and say in one line what was added to and cleared from the list.

## 4. Offer the skill that fits

Check each "Needs you" item against the skills available in the session (the Smithers skills, the Hive Mind skills such as `create-brief`, `linear-project-update` and `create-launch-post`, and `my-voice` for anything she will send). When one covers the task, name it and ask Katie whether to run it. Ask; do not run it unprompted.

Other summary kinds use the same command with a different kind, for example `kosh-results`.
