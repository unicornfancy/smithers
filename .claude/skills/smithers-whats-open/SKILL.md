---
name: smithers-whats-open
description: Produce and save a "what's open" summary for one of Katie's projects, pulled from every source on the project. Use when asked "what's open on <project>", "where does <project> stand", "catch me up on <project>", or "refresh what's open on <project>".
---

# What's open on a project

Reads every source linked to the project, tells Katie what is open, and saves the answer so the Smithers project page shows it with its age (green to 5 days, yellow 6 to 14, red from 15). See the `smithers` skill for the CLI basics. Everything here is read-only except the final save, which writes only to her local vault.

## 1. Read every source

Start with `smithers project <slug>`, then read each of these that the project has:

- **GitHub** (`github_repo`): open issues with comments, open PRs, and the last few merged PRs. Read the threads, not only the titles; later comments often say which checklist items are really still open.
- **Linear** (`linear_project_id`): the project with `get_project`, its latest updates, and its open issues. Read the comments on any issue that carries a date or is blocked.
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

If the project has a `reply_thread`, update the reply owed entry from its last public message (`smithers needs add --kind reply-owed` or `smithers needs clear <slug> reply-owed`; see "Needs you" in the `smithers` skill). Then give Katie the same content in the reply, leading with "Needs you".

## 4. Offer the skill that fits

Check each "Needs you" item against the skills available in the session (the Smithers skills, the Hive Mind skills such as `create-brief`, `linear-project-update` and `create-launch-post`, and `my-voice` for anything she will send). When one covers the task, name it and ask Katie whether to run it. Ask; do not run it unprompted.

Other summary kinds use the same command with a different kind, for example `kosh-results`.
