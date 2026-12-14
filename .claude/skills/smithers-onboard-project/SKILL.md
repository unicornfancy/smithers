---
name: smithers-onboard-project
description: Bring a project that is already under way into Katie's Smithers vault, or deepen a thin one, by sweeping Zendesk, Slack, Linear, GitHub, P2 and the Hive Mind for everything about it. Use when asked to "onboard <project>", "I'm taking over <project>", "catch Smithers up on <partner>", "fill in the registry for <project>", or when a project has history but few fields set.
---

# Onboard a project in flight

A new project has little to find: a Linear project, a P2 post, usually one Zendesk thread. Use `smithers-new-project` for those. This skill is for a project with history, where the work is finding and sorting what already exists: taken over from another TAM, returned to after time away, or created early and never filled in.

See the `smithers` skill for the CLI and the registry rules. Everything here is read-only except writes to the vault through the CLI, and those happen after Katie has seen the proposal.

## 1. Start from what is saved

```
smithers project <slug>
```

No project yet: run `smithers-new-project` first, then come back. Note which registry fields are empty; those drive the sweep. Earlier phases of the same partner (`smithers projects <partner>`) often hold contacts, the repo and staging details that still apply.

## 2. Sweep the sources

Run the sources in parallel where you can. For each, collect records, people, and open asks. Keep a list of what you could not read.

**Hive Mind** (`~/Team51-Hive-Mind/knowledge/partners/<partner>/`)
- `partner-knowledge.md` frontmatter `contacts`, plus the project folder (zendesk notes and other written notes). Read-only. Do not open call transcript files there; see **Calls**.

**Zendesk** (context-a8c `zendesk` provider)
- Start from the linked ticket: its requester and organization. `type:ticket organization:<name>` returns the partner's whole history in one search, including tickets from other requesters in the org.
- No organization: search by every known contact address: `requester:<email>`, then the bare address to catch tickets where they were cc'd. Include closed tickets; they show who else writes in.
- For open and pending tickets: read the comments, note the assignee and the last public message.
- User lookups by id often return nothing through the connector. Take names and addresses from the `via.source.from` field of a ticket's first comment, and list unresolved requester ids under "Need your call".
- People: requesters, cc'd addresses (`/api/v2/tickets/{id}/email_ccs` via `generic-get`), and names in signatures.

**Linear** (claude.ai connector for project links, as in `smithers-new-project`)
- Project links, status updates, open issues and their assignees, the design issues linked to the project.
- Milestones (`get_project` with `includeMilestones: true`). If the project has none, add the team template's milestones and phase issues as the "Milestones" paragraph in `smithers-new-project` describes, and say so in the report.

**GitHub** (`gh`, read-only)
- Open issues and PRs on the project repo: authors, assignees, reviewers, and any handoff notes in PR bodies. PR bodies often hold the testing setup for staging.

**P2**
- The project post and its comments. Launch-team AFK and handover posts name who covered and what they left open.

**Slack** (context-a8c `slack` provider)
- Search the partner name, the site domain and open ticket numbers. Public channels only; say so. Read any thread Katie links.

**Calls**
- Saved call notes, for names and roles, through `smithers calls list --project <slug>` and `smithers calls show <file>`. Do not open the files in the vault's `Call Notes/` folder: they hold the transcript too.
- Never read a raw call transcript or recording in a session, wherever it is stored (the Hive Mind project folder, Drive, the transcription service). Transcripts are processed only by the Smithers web app's Process Call step, which runs on the company API key. If a call has a transcript but no saved notes, list it with what could not be read and ask Katie to run Process Call on it in the web UI.

**Unknown requesters**
- When a requester id will not resolve, open one of that requester's tickets with `get-ticket` and read `via.source.from`. Shared mailboxes show up this way: notification emails from the store or a contact form, sent from one partner address.
- Read tickets that are not closed before asking Katie about them. Pending tickets are often already answered and only waiting to close.

## 3. Sort what you found

| Kind | Goes to |
| --- | --- |
| Partner-side people | `contacts` (ask first when inferred, see below) |
| Our people and what they did | `team` |
| Tickets from known contacts | `zendesk_tickets` |
| Repo, staging, production, P2, Figma, designs (a Spacefast space or other non-Figma designs), kickoff notes, Drive, Slack channel | `project set` fields |
| How to test on staging | `staging_notes` |
| Open asks, stalled work, decisions pending | a `whats-open` summary, not the registry |

The registry holds stable facts. Status belongs in summaries, which go stale and get refreshed.

## 4. Save the facts, then show one proposal

Create the project and save everything that comes from a system of record straight away; those facts do not need a yes. Hold back only what needs her call, and carry on filling the registry as she answers in conversation.

Group the proposal so Katie can answer quickly:

- **Saved** - facts from systems of record, with the source of each.
- **Need your call** - inferred people ("jo@example.com was cc'd on 12 closed tickets. Add as a partner contact?"), conflicts between sources, and which ticket is the reply thread. Offer your best guess for each, and link the records behind every question (the ticket, the thread, the issue) so she can check the context in one click. For tickets, give the last action date and who made it, so she is not asked to decide on something she has to go and read first.
- **Not read** - sources that were unavailable, private, or too large, so she knows the gaps.
- **Counts** - tickets, issues and threads found per source, so a thin result is visible.

For a long history, do not read everything. Read open and recent records in full, list older ones by title, and say where you drew the line.

## 5. Finish the write-up

Use the registry commands in the `smithers` skill for her answers. Then:

- Save or refresh the summary with `smithers-whats-open`.
- Offer, separately, to add confirmed partner contacts to the Hive Mind partner file. It is shared with the team, so only on her say-so.

## 6. Report

What was saved, what is waiting on her answers, and what could not be read. Link the project page.
