---
name: smithers
description: Work with Katie's Smithers project system from any session — look up a project, add an open item or follow-up, or run Kosh QA audits on a project site. Use when asked to "run kosh on <project>", "QA the staging site for <partner>", "what's the staging URL for <project>", "add an open item to <project>", or "add a follow-up for <partner>".
---

# Smithers

Smithers is Katie's local project workbench. Project data lives as markdown in her vault (`~/Documents/A8C Claude`). Use the CLI below rather than editing vault files by hand: it goes through the same atomic write helpers and QA queue as the web UI, so the UI stays in step.

```
~/smithers/bin/smithers <command>
```

Output is JSON. Errors are JSON on stderr with `reason` and `message`, and a non-zero exit.

If the reason is `server-unreachable`, the local server is down. Tell Katie; it normally runs under launchd (`com.smithers.dev`) and logs to `~/.smithers/dev-server.log`. Do not start a second copy.

## Find the project first

Katie names projects loosely ("Acme", "the bakery site"). Resolve to a slug before anything else:

```
smithers projects acme
```

- One match: use it.
- Several matches (phases of the same partner are common): prefer the one whose `status` is `hot` or `active` and whose name fits what she said. If two still fit, ask which.
- No match: say so and show the closest names. Do not guess a slug.

`smithers project <slug>` returns everything about one project: links (staging, production, GitHub, Linear, P2, Figma, designs, kickoff notes, Drive), the registry (contacts, team, reply thread, staging notes), Zendesk tickets, the body with open items, and sibling notes.

To correct a saved link or status when Katie gives a new value:

```
smithers project set <slug> --staging https://example.wpcomstaging.com/ --github owner/repo
```

Fields: `--status --partner --github --staging --production --p2 --figma --designs --kickoff --drive --slack --hm-partner --hm-project`. An empty value clears the field. Names and slugs are changed in the web UI only.

## The registry: read it first, fill it in as you go

`smithers project <slug>` is the first lookup for any project task. Besides links it returns the registry, the facts an agent would otherwise have to rediscover:

- `partner_contacts`: partner-side people from the Hive Mind partner file (read-only here).
- `contacts`: partner-side people recorded on this project. Search Zendesk by every address in both lists, not just the requester of one ticket.
- `team`: who on our side works on it (designer, developer, covering TAM).
- `reply_thread`: the Zendesk ticket Katie confirmed for partner replies. `zendesk_tickets` lists every attached ticket.
- `staging_notes`: how to test on staging (test content, payment, where emails land, known traps).

When you uncover one of these facts while doing other work, record it. Do not leave it in the chat only.

| Found | Do |
| --- | --- |
| A fact from a system of record (a ticket from a known contact, a repo, a staging detail you verified, who authored a PR or design) | Save it, and mention it in one line of your reply |
| A person you are inferring (an address cc'd on partner email, a name in saved call notes, an unknown sender) | Ask Katie first: "X was cc'd on N tickets. Add as a partner contact?" Save on her yes |
| Which ticket is the reply thread | Always confirmed by Katie, never assumed |
| Something that contradicts what is saved | Show both and ask; do not overwrite |

```
smithers project contact add <slug> --email <email> --name "<name>" --role "<role>" --source "<where found>"
smithers project team add <slug> --name "<name>" --role "<role>" --handle <handle>
smithers project ticket add <slug> <zendesk id>
smithers project set <slug> --reply-thread <zendesk id>
smithers project set <slug> --staging-notes-file <markdown file>
```

`contact add` and `team add` merge into an existing entry with the same email or name. `--staging-notes-file` replaces the notes, so read the current `staging_notes` first and write back the full text. Keep notes to facts someone needs before testing; dated one-off findings belong in a summary.

Partner contacts worth sharing with the team belong in the Hive Mind partner file too. That is a team-visible change, so offer it; do not do it unasked.

## Run Kosh on a project site

Kosh is the team's QA suite: `functional-design`, `performance`, `a11y`, `aeo`. Each run takes several minutes and they run one at a time, so all four can take the better part of an hour.

1. Resolve the project and pick the URL.
   - "staging" or "production" in the request: use `--target staging|production`, which reads the saved URL.
   - A URL in the request: use `--url <url>`.
   - Neither: ask which. Do not default to production.
2. Confirm the URL with Katie before queuing: show the exact address and which field it came from, and wait for her yes. Saved URLs go stale, and WordPress.com staging sites often refuse automated visitors (a 403 or a coming-soon page), in which case she needs to supply a Share Link URL instead. Skip this only when she gave the URL herself in the same request.
3. Queue the runs. Default is all four types; narrow with `--type` when she asks for one ("just accessibility" is `a11y`).

   ```
   smithers qa start <slug> --target staging
   smithers qa start <slug> --url https://example.com --type a11y,performance
   ```

4. Tell her the runs are queued, with the `report_page` link, then wait in the background so she can keep working:

   ```
   smithers qa wait <runId> <runId> ... --timeout 90
   ```

   Run this as a background command. It prints progress to stderr and the final results to stdout.
5. Report what came back, per test type: the counts, then the critical and high findings in a sentence each (issue, where, why it matters). Mention medium and low only as counts unless asked. Link each `report_page`.

### When a run fails

- `failure_kind` starting `gated:` (coming-soon, password, private): the site is not publicly reachable. Ask Katie for a Share Link URL and start again with `--url`.
- `failure_kind` starting `unknown-command:`: her Kosh clone is older than the test type. Tell her to use Update Kosh in Smithers settings.
- An error about the project not being linked to a Hive Mind partner: the run finished but the report could not be archived. Tell her which frontmatter field is missing (`hive_mind_partner_slug` or `partner`).
- Anything else: quote `error_message` and stop. Do not retry on your own.

### Side effects to know about

- A completed run archives its report to Team51 Hive Mind under the partner's `Kosh Reports/` folder and commits it. That is shared with the team.
- Never turn findings into GitHub issues without being asked. When asked, do it from the report page so Katie picks the findings.
- `smithers qa cancel <runId>` stops a queued or running run.

## Review a project's open GitHub issues

For "where do the open tickets stand on <project>" or when Katie is picking a project back up:

1. Get `github_repo` from `smithers project <slug>`.
2. Read the open issues with their comments, and the open pull requests, since handoff notes usually live on draft PRs:

   ```
   gh issue list -R <repo> --state open --limit 200 --json number,title,labels,assignees,createdAt,updatedAt,author,body,comments
   gh pr list -R <repo> --state open --json number,title,isDraft,author,updatedAt,headRefName
   gh pr view <n> -R <repo> --json body,mergeable,statusCheckRollup
   ```

3. Read the threads, not just the titles. Then report, leading with what needs Katie: for each issue, where it stands, who has the next move, and what is blocking it. Group by state (ready to ship, waiting on partner, waiting on design or dev, stale) rather than by issue number. Call out anything with no owner.

This is read-only. Do not comment on, label, assign or close issues unless asked.

## Open items and follow-ups

```
smithers task add <slug> "Confirm DNS cutover date with partner" --priority high --due 2026-12-10
smithers followup add "Acme Phase 2" "Waiting on product photos" --by 2026-12-09 --source "Zendesk 1234567"
smithers followup list
```

- `task add` appends a checkbox to the project's open items. Hive Mind projects are read-only and return `hive-mind-project`.
- `followup add` takes the project's display name, not the slug, because that is what the Follow-ups table shows.
- Add only what Katie asked for. If you notice something that looks like it should be tracked, suggest it instead of writing it.

## Needs you

The projects home lists what is waiting on Katie across every project, longest-waiting first, with replies owed at the top.

```
smithers needs list
smithers needs add <slug> "Jo asked for the launch date" --kind reply-owed --since 2026-12-01 \
  --url https://a8c.zendesk.com/agent/tickets/1234567 --source "Zendesk 1234567"
smithers needs clear <slug> reply-owed --note "Replied Dec 4"
```

**Reply owed.** Whenever you read a project's `reply_thread`, look at the last public message:

- From the partner: `needs add --kind reply-owed`, with `--since` set to that message's date and one sentence on what they asked. If an earlier ask on the thread is also unanswered, say so in the same sentence.
- From us: `needs clear <slug> reply-owed`.

Re-adding the same unanswered message does nothing, and a message Katie cleared by hand (she answered on a call, say) stays cleared, so it is safe to run on every read. A newer partner message replaces the older entry.

**Other items.** `--kind item` (the default) files anything else that is waiting on her. Two skills manage these on their own: `smithers-whats-open` files and closes them for the project it is refreshing, and `smithers-needs-you-check` closes settled ones across every project. Outside those, add one only when Katie asks, as with open items.

Never clear an entry because a draft exists. Only a sent reply, or Katie, clears it.

**Due and hidden.** `needs add ... --due YYYY-MM-DD` records the day an entry has to be done by, when a source gives one; due and overdue entries lead the Today page. `needs hide <slug> <id> --until YYYY-MM-DD [--note <why>]` keeps an open entry off the Today page until that day, and `--until now` shows it again. Hiding is Katie's control ("Later" on the Today page). Use it yourself only when she asks, or as `smithers-needs-you-check` describes.

**Steps.** The project page shows the project's Linear milestones as steps, with each open item under its step. An entry that links to a Linear issue in the project takes that issue's milestone. Any other entry can carry a step: `needs add ... --step <milestone name>` when filing, or `needs step <slug> <id> --to <milestone name>|none|auto` later (`none` is "Everything else", `auto` goes back to the link). Set a step only when the source makes it clear. Katie can move an entry on the page, and a step she set is never changed by these commands.

What other people owe on a project is a separate list, saved whole by `smithers-whats-open` with `smithers waiting save <slug> --file <json>` and read with `smithers waiting list <slug>`. Each item has `text`, `owner`, and optionally `since`, `url`, `source` and `step`.

**Proposals and approvals.** Each open entry can carry what an agent would do about it, shown on the Today page (`/today`) for Katie to approve, send back with a note, or skip:

```
smithers needs propose <slug> <id> --mode approve|draft|you --summary "<the action>" --detail-file <markdown>
smithers needs approvals
```

Only the Today page records an answer; there is no command for it. `smithers-needs-you-check` prepares proposals and `smithers-run-approvals` carries out the approved ones. Changing a proposal's text discards the answer it had. A `you` proposal can carry two to five ready-made answers with `--options "A|B|C"`; the one she picks comes back as `decision.choice`. `smithers-needs-you-check` says when options fit.

Entries that belong to no project live on the slug `general`, which the `needs` commands take like a project slug. Smithers adds one there by itself each Monday: the weekly update reminder, with a proposal to draft the update. Once the draft is saved the same entry proposes posting it to the week's thread. `smithers-run-approvals` says what an approval of each runs.

## Drafts

Anything Katie will send herself (a partner reply, a P2 post, a Slack message) is saved as a draft on the project. Write the text with `my-voice`, put it in a markdown file, then:

```
smithers draft save <slug> --title "Acme - reply on launch date" --file <markdown> \
  --channel zendesk --thread https://example.zendesk.com/agent/tickets/1234567 --needs <needs entry id>
smithers draft list <slug>
```

- `--channel` is one of `zendesk`, `p2`, `slack`, `email`, `linear`, `github`. `--thread` is the URL or ticket id the draft answers. Both are optional; set them when you know them.
- The file holds the draft text only. The title becomes its heading, so do not repeat it in the file.
- The result has `draft_id`, `file` and `url`. Give Katie the `url`: it opens the draft in the editor, where she edits and archives it. The draft also shows on `/drafts` and the project's Drafts tab.
- The save keeps your first pass as the baseline for learning from her edits (in the draft's frontmatter and as a copy in `Drafts/Originals/`). Do not write either by hand, and do not edit a saved draft's file; to revise, save a new draft.
- `--needs <id>` adds a "Review draft" link to that entry's proposal on the Today page. The entry needs a proposal first (`needs propose`), and one Katie has already answered is refused: prepare the new proposal, then save the draft. `needs propose ... --draft <draft_id>` links a draft that is already saved.
- Saving a draft sends nothing, answers nothing and clears nothing. Never send it yourself.

`smithers draft list` with no slug lists every draft.

## Weekly updates

One file per ISO week, shown and edited at `/weekly-updates`. A week is named for the Monday the update is posted: Week N debriefs the Monday to Friday before it.

```
smithers weekly show [<isoWeek>]
smithers weekly save [<isoWeek>] --file <markdown> [--sources "Linear,Zendesk,GitHub"]
```

- `show` returns the saved body, the dates the update `covers`, and `edited_since_first_pass`. With no week it uses the current ISO week Monday to Thursday and the next one Friday to Sunday.
- `save` refuses to replace a saved week (`exists`). `--force` replaces it and keeps the old file as a timestamped backup beside it; use it only on Katie's yes.
- Week ids look like `2026-W19`.

To write one, use the `smithers-weekly-update` skill. Saving is local; nothing is posted to P2.

## Not here yet

Call notes and agendas still live only in the web UI at http://localhost:3000. Do not edit those vault files directly.

Call transcripts stay in the web UI for good: its Process Call step is the only place a transcript is analysed, because it runs on the company API key. In a session, read the saved call notes it produces and never the raw transcript or recording, wherever that is stored.

**Reading call notes.** Read them only with `smithers calls list` and `smithers calls show <file>`. Do not open, search or grep the files in `Call Notes/` directly.

Transcripts are kept apart from the notes, in the web app's own transcript folder outside the vault (`transcripts/` under its data folder, `~/.smithers` by default). Never read, list, search or copy anything in that folder, or in a `call-transcripts/` folder in the Hive Mind clone. If a notes file ever turns up with a transcript in it, stop reading it and run `smithers calls move-transcripts`, which moves the transcript out without showing it.

```
smithers calls list --since 2026-12-07            # also --project <slug>
smithers calls show "<file name from the list>"   # notes only
smithers followup list --project "<project name>" # one project's follow-ups
```
