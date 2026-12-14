"use client";

import {
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Save,
  Send,
  Sparkles,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import {
  generateWeeklyUpdateAction,
  saveWeeklyUpdateAction,
} from "@/app/weekly-updates/actions";
import { postCommentToP2Action } from "@/app/projects/[slug]/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HandleCheckBanner } from "@/components/handle-check-banner";
import { Markdown } from "@/components/markdown";
import type { WeeklyFacts } from "@/lib/server/weekly-facts";
import type { TeamWeeklyPostResult } from "@/lib/server/team-weekly-post";

interface Props {
  isoWeek: string;
  weekStart: string;
  weekEnd: string;
  teamPost: TeamWeeklyPostResult;
  /** Existing saved body (if the user already drafted this week's update). */
  initialBody: string;
  /** AI's first pass from a prior generate, snapshotted in frontmatter. */
  initialOriginalBody: string | null;
  apiKeyConfigured: boolean;
}

export function WeeklyUpdateEditor({
  isoWeek,
  weekStart,
  weekEnd,
  teamPost,
  initialBody,
  initialOriginalBody,
  apiKeyConfigured,
}: Props) {
  const [body, setBody] = React.useState(initialBody);
  // Tracks the AI's first pass for this week. Survives reloads via
  // frontmatter, gets refreshed on Regenerate. Passed through to save
  // so the learn-from-weekly-archives loop can compute the diff later.
  const [originalBody, setOriginalBody] = React.useState<string | null>(
    initialOriginalBody,
  );
  const [facts, setFacts] = React.useState<WeeklyFacts | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [userNotes, setUserNotes] = React.useState("");
  const [showPreview, setShowPreview] = React.useState(false);
  const [p2Confirming, setP2Confirming] = React.useState(false);
  const [p2Posting, setP2Posting] = React.useState(false);
  const [p2CommentLink, setP2CommentLink] = React.useState<string | null>(null);
  // Post failures stay visible here — toasts disappear too fast to read.
  const [p2Error, setP2Error] = React.useState<string | null>(null);

  // Thread URL is editable: pre-filled when auto-detection matched a
  // specific post (authenticated ContextA8C search first, public REST
  // fallback), manual paste otherwise. When detection falls back, the
  // hint below the row says where it searched and why nothing matched.
  const [threadUrl, setThreadUrl] = React.useState(
    teamPost.kind === "found" ? (teamPost.url ?? "") : "",
  );

  async function handlePostToThread() {
    const target = threadUrl.trim();
    if (!target || p2Posting || p2CommentLink) return;
    if (!p2Confirming) {
      setP2Confirming(true);
      setP2Error(null);
      return;
    }
    setP2Posting(true);
    try {
      const result = await postCommentToP2Action({
        p2_post_url: target,
        markdown: body,
      });
      if (!result.ok) {
        setP2Error(result.message);
        setP2Confirming(false);
        return;
      }
      setP2Error(null);
      setP2CommentLink(result.comment_link ?? target);
      toast.success(
        result.post_title
          ? `Posted to "${result.post_title}"`
          : teamPost.title && teamPost.url === target
            ? `Posted to "${teamPost.title}"`
            : "Posted to the weekly thread",
      );
    } catch (err) {
      setP2Error(err instanceof Error ? err.message : "Posting failed");
      setP2Confirming(false);
    } finally {
      setP2Posting(false);
    }
  }

  async function handleGenerate() {
    if (!apiKeyConfigured) {
      toast.error("Set ANTHROPIC_API_KEY in .env.local to generate.");
      return;
    }
    setGenerating(true);
    try {
      const result = await generateWeeklyUpdateAction(
        isoWeek,
        userNotes ? { user_notes: userNotes } : undefined,
      );
      if (!result.ok) {
        toast.error(result.message ?? result.reason);
        return;
      }
      setBody(result.data.body);
      setOriginalBody(result.data.body);
      setFacts(result.facts);
      toast.success(
        `Drafted from ${result.facts.projects.length} project${result.facts.projects.length === 1 ? "" : "s"}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generate failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (!body.trim()) {
      toast.error("Nothing to save.");
      return;
    }
    setSaving(true);
    try {
      const result = await saveWeeklyUpdateAction({
        iso_week: isoWeek,
        body,
        // Send the snapshot only when we have one — vault preserves
        // whatever's in the file when this is undefined.
        original_body: originalBody ?? undefined,
      });
      if (!result.ok) {
        toast.error(result.reason);
        return;
      }
      toast.success(`Saved to ${result.relative_path}`);
      // Fire-and-forget: if the user edited the AI's first pass, run
      // the learn loop over the 5 most recent diff'd weekly updates.
      // No-op when there's no snapshot or no diff (the route returns
      // applied: []).
      if (originalBody && originalBody.trim() !== body.trim()) {
        fetch("/api/learn-from-weekly-archives", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
          .then((r) => r.json())
          .then((data: { ok: boolean; applied?: { filename: string }[] }) => {
            if (data.ok && data.applied && data.applied.length > 0) {
              const n = data.applied.length;
              toast.success(
                `${n} learning${n === 1 ? "" : "s"} added to weekly-update style`,
              );
            }
          })
          .catch(() => {
            /* fire-and-forget; surface nothing on failure */
          });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <CalendarDays className="text-muted-foreground size-4" />
            {isoWeek} · {weekStart} → {weekEnd}
            <span className="text-muted-foreground/70 ml-auto text-xs font-normal">
              <TeamPostLink result={teamPost} />
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          <textarea
            value={userNotes}
            onChange={(e) => setUserNotes(e.target.value)}
            placeholder="Optional notes for this run (e.g. 'AFK Mon-Wed next week', 'mention shareable launch'). The agent reads these alongside the auto-collected facts."
            rows={2}
            className="border-input focus-visible:ring-ring w-full resize-none rounded-md border bg-transparent px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-1"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant={!body.trim() ? "default" : "secondary"}
              size="sm"
              onClick={handleGenerate}
              disabled={generating}
              className="gap-1.5"
            >
              {generating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              {generating ? "Generating…" : body ? "Regenerate" : "Generate"}
            </Button>
            <Button
              size="sm"
              variant={body.trim() && !p2Confirming ? "default" : "secondary"}
              onClick={handleSave}
              disabled={saving || !body.trim()}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleCopy}
              disabled={!body.trim()}
              className="gap-1.5"
            >
              <Copy className="size-3.5" />
              Copy
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowPreview((p) => !p)}
              className="ml-auto"
            >
              {showPreview ? "Edit" : "Preview"}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-2">
            <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Weekly thread
            </span>
            <input
              type="text"
              value={threadUrl}
              onChange={(e) => {
                setThreadUrl(e.target.value);
                setP2Confirming(false);
                setP2Error(null);
              }}
              disabled={p2Posting || Boolean(p2CommentLink)}
              placeholder={
                teamPost.kind === "found"
                  ? "Auto-detected — edit to override"
                  : "Paste the team weekly thread post URL to enable posting"
              }
              className="border-input focus-visible:ring-ring h-7 min-w-64 flex-1 rounded-md border bg-transparent px-2 text-xs focus-visible:outline-none focus-visible:ring-1 disabled:opacity-60"
            />
            {p2CommentLink ? (
              <Button size="sm" variant="ghost" asChild className="gap-1.5">
                <a href={p2CommentLink} target="_blank" rel="noreferrer">
                  <Check className="size-3.5" />
                  View comment
                </a>
              </Button>
            ) : (
              <Button
                size="sm"
                variant={p2Confirming ? "default" : "outline"}
                onClick={handlePostToThread}
                disabled={p2Posting || !body.trim() || !threadUrl.trim()}
                className="gap-1.5"
                title={
                  threadUrl.trim()
                    ? `Comment will post to ${threadUrl.trim()}`
                    : "Paste the weekly thread post URL first"
                }
              >
                {p2Posting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                {p2Posting
                  ? "Posting…"
                  : p2Confirming
                    ? "Confirm post to weekly thread?"
                    : "Post to thread"}
              </Button>
            )}
          </div>
          {p2Error ? (
            <p
              role="alert"
              className="mt-1 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs leading-snug text-destructive"
            >
              <span className="font-medium">Post to thread failed:</span>{" "}
              {p2Error}
            </p>
          ) : null}
          {teamPost.kind !== "found" && !p2CommentLink ? (
            <DetectionHint result={teamPost} />
          ) : null}
          {originalBody && originalBody.trim() !== body.trim() ? (
            <p className="text-muted-foreground/80 mt-1 text-xs italic">
              Your edits will feed into{" "}
              <code className="bg-muted rounded px-1 py-0.5 font-mono not-italic">
                my-voice/WEEKLY_UPDATE_STYLE.md
              </code>{" "}
              on save — the agent learns the diff against the AI's first pass.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Draft</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0">
            {body ? (
              <HandleCheckBanner
                text={body}
                onApply={setBody}
                label="@-handle check"
              />
            ) : null}
            {showPreview ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                {body ? (
                  <Markdown source={body} />
                ) : (
                  <p className="text-muted-foreground italic">
                    No draft yet — click Generate.
                  </p>
                )}
              </div>
            ) : (
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  apiKeyConfigured
                    ? "Click Generate to draft from this week's activity, or paste your own."
                    : "Set ANTHROPIC_API_KEY in .env.local to enable Generate. You can still edit and save manually."
                }
                rows={32}
                className="border-input focus-visible:ring-ring w-full resize-y rounded-md border bg-transparent p-3 font-mono text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-1"
              />
            )}
          </CardContent>
        </Card>

        <FactsPanel facts={facts} />
      </div>
    </div>
  );
}

function DetectionHint({ result }: { result: TeamWeeklyPostResult }) {
  let message: string;
  if (result.kind === "not-configured") {
    message =
      "Auto-detection is off — set p2.team_p2_url in config.local.yaml to your team P2.";
  } else if (result.reason === "unparseable-team-url") {
    message =
      "Couldn't parse p2.team_p2_url in config.local.yaml — check it's a full site URL.";
  } else if (result.reason === "search-off") {
    message = `Didn't search ${result.siteHost ?? "the team P2"}: ContextA8C is switched off in Smithers (mcps.context_a8c.enabled in config.local.yaml). Ask the agent to find the thread, or paste its URL here.`;
  } else if (result.reason === "search-unavailable") {
    message = `Couldn't search ${result.siteHost ?? "the team P2"} — ContextA8C is unavailable (mock mode or expired session) and the site's public API requires auth. Paste the thread URL manually.`;
  } else {
    const terms = (result.searchTerms ?? []).map((t) => `"${t}"`).join(", ");
    message = `Searched ${result.siteHost ?? "the team P2"}${terms ? ` for ${terms}` : ""} — no matching post. Check the site and title_patterns under p2 in config.local.yaml, or paste the thread URL manually.`;
  }
  return (
    <p className="text-muted-foreground/80 mt-1 text-xs italic">
      {message}
    </p>
  );
}

function TeamPostLink({ result }: { result: TeamWeeklyPostResult }) {
  if (result.kind === "not-configured") {
    return (
      <span className="text-muted-foreground/60">
        team P2 not configured
      </span>
    );
  }
  if (!result.url) return null;
  const label =
    result.kind === "found"
      ? "This week's P2 post"
      : "Team P2 (find Monday's post)";
  return (
    <a
      href={result.url}
      target="_blank"
      rel="noreferrer"
      className="hover:text-foreground inline-flex items-center gap-1 underline-offset-2 hover:underline"
      title={result.title ?? result.url}
    >
      <ExternalLink className="size-3" />
      {label}
    </a>
  );
}

function FactsPanel({ facts }: { facts: WeeklyFacts | null }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">
          Facts
          {facts ? (
            <span className="text-muted-foreground ml-1.5 text-xs font-normal">
              · {facts.projects.length} project
              {facts.projects.length === 1 ? "" : "s"}
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {!facts ? (
          <p className="text-muted-foreground text-xs italic">
            Click Generate to collect this week's per-project activity. The
            facts feed the agent's draft and stay visible here so you can
            cross-check the prose.
          </p>
        ) : facts.projects.length === 0 ? (
          <p className="text-muted-foreground text-xs italic">
            No partner / team projects in scope.
          </p>
        ) : (
          facts.projects.map((p) => (
            <div key={p.slug} className="space-y-1">
              <p className="text-foreground text-xs font-medium">{p.name}</p>
              <ul className="text-muted-foreground space-y-0.5 text-xs">
                {p.events.length > 0 ? (
                  <li>
                    {p.events.length} activity event
                    {p.events.length === 1 ? "" : "s"}
                  </li>
                ) : null}
                {p.linearUpdates.length > 0 ? (
                  <li>
                    {p.linearUpdates.length} Linear update
                    {p.linearUpdates.length === 1 ? "" : "s"}
                  </li>
                ) : null}
                {p.recentCalls.length > 0 ? (
                  <li>
                    {p.recentCalls.length} call
                    {p.recentCalls.length === 1 ? "" : "s"}:{" "}
                    {p.recentCalls.map((c) => c.title).join(", ")}
                  </li>
                ) : null}
                {p.recentDrafts.length > 0 ? (
                  <li>
                    {p.recentDrafts.length} draft
                    {p.recentDrafts.length === 1 ? "" : "s"}
                  </li>
                ) : null}
                {p.myZendeskReplies.length > 0 ? (
                  <li>
                    {p.myZendeskReplies.length} my Zendesk repl
                    {p.myZendeskReplies.length === 1 ? "y" : "ies"}
                  </li>
                ) : null}
                {p.openTasks.length > 0 ? (
                  <li>
                    {p.openTasks.length} open task
                    {p.openTasks.length === 1 ? "" : "s"}
                  </li>
                ) : null}
                {p.events.length === 0 &&
                p.linearUpdates.length === 0 &&
                p.recentCalls.length === 0 &&
                p.recentDrafts.length === 0 &&
                p.myZendeskReplies.length === 0 &&
                p.openTasks.length === 0 ? (
                  <li className="italic">no activity this week</li>
                ) : null}
              </ul>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
