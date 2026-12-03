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
- `partner-knowledge.md` frontmatter `contacts`, plus the project folder (call transcripts, zendesk notes). Read-only.

**Zendesk** (context-a8c `zendesk` provider)
- Search by every known contact address: `requester:<email>`, then the bare address to catch tickets where they were cc'd. Include closed tickets; they show who else writes in.
- For open and pending tickets: read the comments, note the assignee and the last public message.
- People: requesters, cc'd addresses (`/api/v2/tickets/{id}/email_ccs` via `generic-get`), and names in signatures.

**Linear** (claude.ai connector for project links, as in `smithers-new-project`)
- Project links, status updates, open issues and their assignees, the design issues linked to the project.

**GitHub** (`gh`, read-only)
- Open issues and PRs on the project repo: authors, assignees, reviewers, and any handoff notes in PR bodies. PR bodies often hold the testing setup for staging.

**P2**
- The project post and its comments. Launch-team AFK and handover posts name who covered and what they left open.

**Slack** (context-a8c `slack` provider)
- Search the partner name, the site domain and open ticket numbers. Public channels only; say so. Read any thread Katie links.

**Calls**
- Call notes in the vault and transcripts in the Hive Mind project folder, for names and roles.

## 3. Sort what you found

| Kind | Goes to |
| --- | --- |
| Partner-side people | `contacts` (ask first when inferred, see below) |
| Our people and what they did | `team` |
| Tickets from known contacts | `zendesk_tickets` |
| Repo, staging, production, P2, Figma, Drive, Slack channel | `project set` fields |
| How to test on staging | `staging_notes` |
| Open asks, stalled work, decisions pending | a `whats-open` summary, not the registry |

The registry holds stable facts. Status belongs in summaries, which go stale and get refreshed.

## 4. Show one proposal

Group it so Katie can answer quickly:

- **Saving** - facts from systems of record, with the source of each.
- **Need your call** - inferred people ("jo@example.com was cc'd on 12 closed tickets. Add as a partner contact?"), conflicts between sources, and which ticket is the reply thread. Offer your best guess for each.
- **Not read** - sources that were unavailable, private, or too large, so she knows the gaps.
- **Counts** - tickets, issues and threads found per source, so a thin result is visible.

For a long history, do not read everything. Read open and recent records in full, list older ones by title, and say where you drew the line.

## 5. Write it on her yes

Use the registry commands in the `smithers` skill. Then:

- Save or refresh the summary with `smithers-whats-open`.
- Offer, separately, to add confirmed partner contacts to the Hive Mind partner file. It is shared with the team, so only on her say-so.

## 6. Report

What was saved, what is waiting on her answers, and what could not be read. Link the project page.
