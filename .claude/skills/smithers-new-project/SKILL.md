---
name: smithers-new-project
description: Set up a new project in Katie's Smithers vault from a Linear project, a Zendesk thread or an incoming P2 post. Use when asked to "set up a new project for <partner>", "add <project> to Smithers", "I've been assigned <project>", or "start Phase 2 of <partner>".
---

# Set up a new project

For a project that already has history (taken over from another TAM, or returned to after time away), use `smithers-onboard-project` after creating it.

Creates the local vault project that every other Smithers skill works from. See the `smithers` skill for the CLI basics. The vault write happens only after Katie has seen the proposal and said yes.

## 1. Collect what she has

She usually has a Linear project, a Zendesk thread, and sometimes an incoming P2 post. A name alone is enough to start.

## 2. Check it is not already there

```
smithers projects <words from the name>
```

Also list `~/Team51-Hive-Mind/knowledge/partners/` for the partner. Earlier phases of the same partner are common: read the most recent one with `smithers project <slug>` and carry over its partner slug, GitHub repo, Slack channel and site URLs unless the new source says otherwise.

## 3. Read the Linear project

Use the claude.ai Linear connector, not context-a8c, which cannot see a project's links.

- Find it with `list_projects` and a `query`. Linear matches the name literally, so "acme bakery" misses "AcmeBakery.org". If nothing comes back, try the words run together, then fall back to `list_projects` with `member: "me"` and match by eye.
- Read it with `get_project` and `includeResources: true`. The links are the main source: P2, production, staging, GitHub repo, Drive, Figma, Zendesk. Labels are free text ("GH Repo", "Project P2"), so map them by URL host, not by label.
- Completed projects for the same partner show up in the same search. Use the one that is in progress and say which ones you skipped.

## 4. Fill gaps from other sources

Linear is the source of truth for the repo and the working P2 post. Save what Linear links, even when the P2 post was written for an earlier phase.

- GitHub repo not linked in Linear: leave it blank. You may list candidates from `gh search repos <name> --owner a8cteam51` for Katie to pick from, but never save one she has not chosen.
- P2 links on `wpspecialprojectsp2.wordpress.com` are the old address. Save them as `team51projects.wordpress.com` with the same path; the old one redirects.
- Zendesk: read the ticket with the context-a8c `zendesk` provider (`get-ticket`, `get-ticket-comments`). If it returns `invalid_token`, save the ticket number anyway and tell Katie to disconnect and reconnect Zendesk on the context-a8c page; it can show as connected while the token is dead.
- Site URLs found in a description rather than a link are guesses. Mark them as such in the proposal.

## 5. Show the proposal

One block: name, slug, partner slug, status, and each link with where it came from. List what is still missing and ask only for those. Flag anything that disagrees between sources. Do not seed open items.

Partner projects need a partner slug. Use the Hive Mind folder name when the partner exists there. When it does not, propose a slug and say that Kosh reports cannot be archived until the Hive Mind partner exists.

## 6. Create it on her yes

```
smithers project create "<name>" --partner <slug> --linear <url> --github <owner/repo> \
  --staging <url> --production <url> --p2 <url> --drive <url> --figma <url> --designs <url> --kickoff <url> \
  --slack <channel> --zendesk <id,id> --status active
```

Returns the slug and the project page. Then record what you already know in the registry (see the `smithers` skill): the partner contact who wrote in, our team from the Linear project, and the Zendesk ticket as `reply_thread` once Katie confirms it. `exists` means the name or slug is taken: stop and show her the existing project.

**Milestones.** Read the Linear project with `includeMilestones: true`. The Smithers project page shows the milestones as the project's steps, so a project needs them. A project made from the team's Linear project template has them already. One made another way (an issue converted to a project, or created without the template) has none.

When the project has no milestones at all, add them and the template's phase issues as part of this setup, without a separate question. This is Katie's standing instruction for the import step, and it is the one Linear change these skills make without asking first:

1. Read the template with `get_template` and the lead team's project template (`list_templates` with `type: "project"` and the lead team). Take the milestone names, the issue titles and their order from it; do not type them from memory, because the template can change.
2. Create each milestone with `save_milestone` (`project`, `name`), one at a time in the template's order, so Linear keeps that order.
3. Create each of the template's issues with `save_issue`: the lead team, the project, the title, state Todo, no assignee, and its milestone by id. An issue named after a milestone goes in that milestone. The others go where the template's own projects have them:

   | Issue | Milestone |
   | --- | --- |
   | Test Mapping | Discovery |
   | Functional QA, Design QA | QA |
   | Post Launch Support / Aftercare | Launch |

   If the template has an issue this does not place, create the rest and ask Katie where that one goes. Skip any issue the project already has under the same title.
4. Read the project again and check the milestone order and that each issue sits in its milestone.
5. Say in the report that the milestones and phase issues were missing and were added.

Limits: only when there are no milestones. If the project has some milestones, or ones that differ from the template, change nothing and tell Katie what is there. Set no dates, assignees or other fields, and leave the project's existing issues as they are; when one plainly belongs in a milestone, say so and let her decide. If the lead team has no project template, add nothing and say so.

## 7. Ask about the kickoffs

Each is visible to the team, so ask about each one separately and skip any that already exist:

- Hive Mind entry: `/add-partner` when the partner folder is missing, then `/add-project`.
- Project P2: `/p2-linear-sync` kickoff. A team automation may take this over, so only run it when she asks.
- Missing links on the Linear project: offer to add them with `save_project` and `links`. This is append-only; a wrong link has to be removed by hand in Linear, so show her the exact title and URL first.
