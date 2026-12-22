# Working with an agent

From 2.0, Smithers is built to be driven by a coding agent such as Claude Code. The agent reads your sources, keeps each project up to date and prepares what needs you. The web app shows the result and takes your answers. Your vault stays the source of truth, and nothing is sent or posted without your say.

This page covers the three pieces: the `smithers` command, the skills, and the Today page that ties them together.

## How a day runs

1. **The agent refreshes your projects.** For each active project it reads GitHub, Linear, Zendesk, Slack and the project's P2 post, and saves a "what's open" summary to the project page.
2. **The agent fills in Today.** Anything waiting on you becomes a "Needs you" entry with a proposal: something to approve, a draft to review, or a question only you can answer.
3. **You answer on the Today page.** Approve, send back with a note, pick one of the offered answers, or hide the entry until later. Answering runs nothing.
4. **The agent carries out what you approved.** It reads your answers, does the approved work and clears the entry. Entries you sent back get a revised proposal.

## The `smithers` command

`bin/smithers` is how an agent reads and writes Smithers data. It talks to the running web app on your own machine, so writes go through the same code as the UI and the two stay in step.

```bash
~/smithers/bin/smithers            # lists every command
~/smithers/bin/smithers projects   # your projects
~/smithers/bin/smithers needs list # what is waiting on you
```

The web app has to be running (`pnpm dev`). Set `SMITHERS_URL` if it is not on `http://127.0.0.1:3000`.

## The skills

The skills live in [`.claude/skills/`](../.claude/skills/). Each one is a folder with a `SKILL.md` that tells the agent how to do one job.

| Skill | What it does |
|---|---|
| `smithers` | Look up a project, add an open item or follow-up, run Kosh QA. The starting point for anything not covered below. |
| `smithers-new-project` | Set up a new project from a Linear project, a Zendesk thread or a P2 post. |
| `smithers-onboard-project` | Bring a project that is already under way into Smithers by sweeping every source for it. |
| `smithers-whats-open` | Write and save the "what's open" summary for one project. |
| `smithers-needs-you-check` | Re-check what is waiting on you across all projects and prepare proposals. |
| `smithers-good-morning` | The daily run: what's open on every project, then the needs-you check. |
| `smithers-monday-start` | The Monday run: the daily run plus a draft of the weekly update. |
| `smithers-weekly-update` | Draft the weekly update from what the sources show you did. |
| `smithers-run-approvals` | Carry out what you approved on Today and revise what you sent back. |
| `smithers-project-thread` | A working conversation about one project, saved back to Smithers at the end. |

### Setting them up

Claude Code finds skills in `~/.claude/skills/`. Link each skill folder there so updates to Smithers reach the agent without copying:

```bash
mkdir -p ~/.claude/skills
for d in ~/smithers/.claude/skills/smithers*/; do
  ln -sfn "${d%/}" ~/.claude/skills/"$(basename "$d")"
done
```

### Before you use them

The skills were written for one person's setup and say so in their text. Read each one before you rely on it, and change what does not match yours:

- **Name and vault path.** They address the author by name and give her vault path. The `smithers` command reads your vault path from your own config, so this matters only where a skill names the path directly.
- **Connectors.** They expect Linear, Zendesk, Slack, GitHub and P2 access through ContextA8C or the matching connectors in your agent. A skill skips a source the project does not have.
- **Voice.** Drafts are written with a `my-voice` skill. Without one, drafts come out in the agent's default voice.
- **Your own rules.** The limits in the next section are written into the skills. If you want different ones, put them in your own `~/.claude/CLAUDE.md` and edit the skills to match.

## What the agent may and may not do

These limits are written into every skill.

- **Nothing is sent for you.** Replies, posts and comments in Zendesk, P2, Slack, email and GitHub are saved as drafts. You send them yourself.
- **One exception, off unless you approve it each time:** the weekly update can be posted to the team's weekly thread after you approve its final text on the Today page. `smithers weekly post-check` has to pass first, and it fails if the draft changed after you approved it.
- **Linear is changed only on your yes** for that one change, given in chat or on the Today page.
- **Call transcripts are never read by the agent.** Transcripts are kept in `~/.smithers/transcripts/`, outside your vault, and only the web app analyses them. The agent reads the saved call notes through `smithers calls list` and `smithers calls show`, which never return transcript text.

### Moving older transcripts out of your vault

Call notes saved before 2.0 hold the transcript inside the notes file. They still work. To move them to the transcript store:

```bash
~/smithers/bin/smithers calls move-transcripts --dry-run   # counts only, changes nothing
~/smithers/bin/smithers calls move-transcripts
```

The command answers with counts and never prints transcript text. It checks each stored copy before it removes the transcript from the notes file.

## Running it on a schedule

The skills are started by hand by default ("good morning", "run my approvals"). If your agent can run scheduled tasks, `smithers-run-approvals` has a section of rules for unattended runs: it waits fifteen minutes after an answer before acting, asks no questions, and never posts the weekly update.
