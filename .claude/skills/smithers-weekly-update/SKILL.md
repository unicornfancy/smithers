---
name: smithers-weekly-update
description: Draft Katie's weekly update for the team P2 from what the sources show she did, and save it to the Smithers weekly-updates editor. Use when asked to "write my weekly update", "generate my weekly update", "draft this week's update", or "weekly update for last week".
---

# Weekly update

Gathers what Katie did in one work week from every source she works in, writes the update in her voice, saves it where the Smithers editor at `/weekly-updates` shows it, and reports. See the `smithers` skill for the CLI.

Everything in steps 1 to 7 is read-only except the save, which writes one file in her local vault. Drafting never posts, sends, comments or replies anywhere. Step 8 posts the update to the team thread, and only when Smithers confirms she approved that exact draft.

## 1. Pick the week

The update covers one work week, Monday to Friday, and is posted the following Monday. Smithers names the file for the week it is posted in, so the update saved as Week N debriefs Week N-1 under "Last Week" and looks ahead to Week N under "This Week".

- Monday to Thursday: cover the previous Monday to Friday. The file is this ISO week.
- Friday to Sunday: cover the week ending now. The file is next ISO week.
- "For last week", or a date she names: cover that week; the file is the week after it.

```
smithers weekly show            # the default week, the dates it covers, and any saved update
smithers weekly show 2026-W19   # a named week
```

`covers` in the result is the Monday to Friday to gather for. State that range in your first line of the reply before gathering. If `exists` is true, read the saved body first: she may already have edited it, and step 5 will not replace it without `--force`.

When the week is not over yet (a Friday run), say so; anything that happens after the run is missing.

## 2. Learn from the last ones

Before gathering, load `my-voice` and read `WEEKLY_UPDATE_STYLE.md` and the weekly update section of `INTERNAL_STYLE_GUIDE.md`. Then `smithers weekly show <isoWeek>` for the two or three most recent saved weeks: they show the project names she uses, the people she tags, and what she keeps and cuts. Where a saved week has `edited_since_first_pass: true`, her final body is the reference, not the first pass.

Where the guides disagree, the newest dated "Learnings" section wins, then the style files, then the old drafts. Note each place you had to choose in the report (step 6).

## 3. Gather

Collect working notes in a scratchpad file, one line per thing that happened, each with its date and source link. Use "me" or the signed-in user in every tool; never type her name or email into a request.

Start with `smithers projects` (skip archived) and `smithers project <slug>` for each active project, to get its repo, Linear project, tickets, reply thread, P2 post and team.

**Per active project**

| Source | What to look for | How |
| --- | --- | --- |
| Linear | Project updates posted in the week, target date or lead changes, issues completed or moved | Linear tools: status updates filtered to the project and the week (the update's diff shows date and lead changes), `get_project`, issues updated in the week |
| Zendesk | Replies she sent on the `reply_thread` and the other attached tickets, and what the partner answered | context-a8c `zendesk` provider. `get-ticket-comments` pages oldest first; for a long thread, `generic-get` on `/api/v2/tickets/<id>/comments?sort_order=desc&per_page=5` reads the newest. Count only comments whose author is her |
| GitHub | Pull requests she opened or merged, issues she opened or commented on | `gh pr list -R <repo> --state all --search "updated:>=<monday>"`, `gh search prs --author "@me" --created ">=<monday>"`, `gh search issues --commenter "@me" --updated ">=<monday>" --include-prs` |
| P2 | Comments and posts she wrote on the project post | context-a8c `wpcom` provider: `content-authoring` → `comments.list` on the P2 site, filtered by her user ID (from the provider's `current_user`) and `after` |
| Smithers | "Needs you" entries cleared in the week with their notes and links, the saved what's-open summary, follow-ups completed, call notes and drafts saved in the week | `smithers needs list <slug>` (cleared entries carry `cleared_at`, `cleared_note`, `cleared_url`), `smithers summary list <slug>`, `smithers followup list` (resolved ones included), `smithers calls list --since <monday>` then `smithers calls show <file>` for call notes, and the vault's `Drafts/` folder by date. Never open or search the files in `Call Notes/` directly, and never a transcript |

**Not tied to an active project**

| Source | What to look for | How |
| --- | --- | --- |
| Zendesk | Other tickets she replied on or was assigned | `search` with `commenter:me updated>=<monday>` and `assignee:me updated>=<monday>`, then the newest comments on each. The search matches tickets she ever commented on, so check the comment dates |
| Slack | Threads where she did something for a teammate or a project: a decision, a fix, a handoff | context-a8c `slack` provider: `search` for `from:me after:<day before monday>`, then `thread` for the ones that are more than a greeting. Public channels only |
| P2 | Posts and comments on the team P2s | `posts-text` with `author: "me"`, and `comments.list` as above, on each team P2 |
| Linear | Updates and issues outside the active projects | status updates with `user: "me"`, issues with `assignee: "me"` or `creator: "me"` updated in the week |
| Calendar | Partner calls (these go on the project's line) and team meetings she attended | Google Calendar tools for the week. Use the internal meeting names the style guide lists, not the invite's wording |
| GitHub | Work in team repos, including the Hive Mind clone at `~/Team51-Hive-Mind` | the `gh search` commands above, `gh pr list --author "@me" --state all` in the Hive Mind clone, and `git log --since` in her own tool repos |

Tickets, threads and repos that belong to no active project are often work she has just inherited or is covering. Keep them; do not drop them because Smithers does not list the project.

If a source cannot be read (a sign-in expired, a private channel, a tool error), carry on and list it under "Not read". Do not fill the gap from memory or from what a normal week looks like.

## 4. Write it

Only report what a source shows happened. Every line in the update traces to at least one line in the working notes.

- **Structure, wording and order:** `WEEKLY_UPDATE_STYLE.md`. A framing bullet when the week has an unusual shape, one bullet per project, "Meetings/Other" last, the same in both sections.
- **Last Week** is what she did, in the first person, with the partner's reaction where a source shows one. Leave out work other people did unless she moved it.
- **This Week** comes from what is open: `smithers needs list`, the what's-open summaries and open items. One short, hedged action per project. Dates she does not control are hedged.
- **Links:** the working notes carry every link; the update follows the linking rules in `my-voice`. Past updates carry no links in the bullets, so add one only where the style guide calls for it.
- **Handles:** verify every @handle against a source before using it: the `matticspace` provider's `wp_username`, a mention in a P2 post, or one of her own saved updates. P2 mentions use the WordPress.com username, which often differs from the Slack name. If a handle cannot be verified, write the first name instead.
- **Inferences stay out.** Who handed a project over, why something slipped, whether she attended a meeting: if no source says it, do not write it. Put it under "Inferences" in the report as a question for her.
- **Gaps are flagged, not hidden.** Where a source was unreadable and the line would normally be there (meetings, when the calendar is down), put a `[NOTE: add X]` marker in the body, as `my-voice` describes, so the gap is visible in the editor.
- No "draft" or "trial" label in the body. The body is what she pastes.

Run the pre-publish checks in `my-voice` and the quality checks in `INTERNAL_STYLE_GUIDE.md` before saving.

## 5. Save

Write the body to a file in the scratchpad, starting with the same heading line the saved weeks use, then:

```
smithers weekly save <isoWeek> --file <path> --sources "Linear,Zendesk,GitHub,P2,Slack,Smithers"
```

List only the sources actually read. The result gives the `page` link and the `file` in the vault.

**The thread it goes on.** The team posts one thread per week on the team P2 and everyone comments on it with their update. Find it before saving and pass its link as `--thread <link> --thread-title "<title>"`, so the editor shows it; the web app often cannot search the P2 itself.

- The team P2 is `p2.team_p2_url` in `config.local.yaml`. The thread is titled "Week N: <Monday> - <Friday>" for the posting week (the week the file is named for, not the week it covers) and is published the weekend before.
- context-a8c `wpcom` provider, `content-authoring` → `posts.list` on that site with `search: "Week N"`. Take the post whose title starts "Week N:" and whose date is within a few days before that Monday. A hit from another year or week is not it.
- If it is not up yet, save without `--thread` and say so in the report. Add it later with `smithers weekly thread <isoWeek> --url <link> --title "<title>"`, which leaves the text alone.

Finding the thread is a read. Nothing is posted to it.

Saving with a thread link puts "Post the Week N update to the thread" on her Today page, showing the saved draft. Saving without one puts a note there that the thread was not found. You do not add these yourself.

If the week is already saved, the command stops with `exists`. Do not reach for `--force`. Show her what is saved and what you would replace it with, and ask. On her yes, `--force` replaces it and keeps the old file as a timestamped backup beside it; give her the backup's name.

Saving keeps your text as the first pass, so the editor can compare it with what she changes and learn from the difference. Do not edit the saved file by hand afterwards; she edits in the editor.

## 6. Report

In this order:

1. The week covered and the week it is saved as. If the week was not over when you ran, say so here.
2. The update, in a code block, ready to paste.
3. The page link from the save result, and the thread link you saved with it (or that the thread was not up yet).
4. **Wasn't sure it belonged** - things you left out or kept on a judgement call, one line each, so she can pull them in or drop them.
5. **Inferences** - anything you could not source, as questions.
6. **Where the guides disagreed** - each choice from step 2, in a line.
7. **Counts** - what each source yielded, so a thin result is visible.
8. **Not read** - sources that were unavailable, private or skipped, and what that probably hides.

End by stating plainly that nothing was posted or sent, that the saved file is a local draft for her to edit, and that approving "Post the Week N update" on the Today page and saying "run my approvals" posts it.

## 7. Offer the skill that fits

If the week's sources surface an open task that a skill in the session covers (the Smithers skills, the Hive Mind skills such as `create-brief` and `linear-project-update`, `my-voice` for anything she will send), name the skill and ask whether to run it. Ask; do not run it.

## 8. Post, only on her approval

Katie allows one kind of post on her behalf: this update, as a comment on the week's thread, after she approved the saved draft on the Today page. `smithers-run-approvals` sends you here for that. Being asked in chat to "post my weekly update" is also her yes, for the draft as it is saved at that moment: show her the saved text and the thread first and post after she confirms.

1. **Check.** `smithers weekly post-check <isoWeek>`. Post only if it returns `ok: true`. It passes when she approved the posting proposal on the Today page and the draft has not changed since. Any other result means do not post: report the `reason` and stop. `edited-after-approval` has already put the entry back on her Today page. Do not work around a refusal, and do not post from a chat yes when the check says `already-posted`.
2. **Look at the thread.** Read the post at `thread_url` and its comments (context-a8c `wpcom`, `content-authoring`, `comments.list` with the post id, filtered to her user ID from the provider's `current_user`). If she already has a top-level comment there, do not post; report it and record it with step 5.
3. **Convert.** The text to post is `body` from the check, nothing added and nothing removed. Turn the markdown into the HTML her past comments on these threads use: the heading line as `<h1>`, "Last Week" and "This Week" as `<h2>`, bullets as `<ul><li>`, bold as `<strong>`, links as `<a>`. Handles stay as plain `@handle`. No footer and no note that an agent posted it.
4. **Post.** `comments.create` on the thread's site with `post` (the thread's post id), `content` and `user_confirmed: true`. One call. If it fails, do not retry in a loop; leave everything as it is and report the error. Write access to WordPress.com is something she switches on for the connector; if it is off, say so.
5. **Record.** Read the comment back to confirm it is there. Then `smithers weekly posted <isoWeek> --url <comment link>` and `smithers needs clear general <entry_id> --note "Posted <date>" --url <comment link>`.
6. **Report** the comment link. If her final text differs from the first pass (`edited_since_first_pass` in `weekly show`), list what she changed and offer to record what it teaches in the weekly update style file. Ask; that repository is committed only when she says.
