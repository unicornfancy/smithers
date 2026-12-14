import Link from "next/link";
import { ChevronRight, ExternalLink, MailQuestion } from "lucide-react";

import { clearNeedsYouByHand } from "@/app/projects/needs-you-actions";
import { AppHeader } from "@/components/app-header";
import { CopyTextButton } from "@/components/copy-thread-opener";
import {
  DueBadge,
  NeedsYouLaterList,
  Proposal,
  SourceLink,
  WaitingBadge,
  type NeedsYouItem,
} from "@/components/needs-you-list";
import { NeedsYouLater } from "@/components/needs-you-later";
import { Markdown } from "@/components/markdown";
import { PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GENERAL_LABEL,
  GENERAL_SLUG,
  hasCurrentDecision,
  isHidden,
  isUrgent,
  listOpenNeedsYou,
  listRecentlyClearedByAgent,
  localToday,
} from "@/lib/server/needs-you";
import { ensureWeeklyUpdateReminder, isPostingProposal, reminderWeek } from "@/lib/server/weekly-reminder";
import { requireConfiguredVault } from "@/lib/server/require-setup";
import { getVault } from "@/lib/server/vault";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · Smithers" };

/**
 * The morning checkpoint. Everything here was prepared by an agent and
 * saved to the vault; the page only shows it and records Katie's answers.
 * Nothing on this page runs a job or writes outside the vault.
 */
export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>;
}) {
  const { item: wanted } = await searchParams;
  await requireConfiguredVault();
  const vault = await getVault();
  const projects = await vault.listProjects().catch(() => []);
  const bySlug = new Map(projects.map((p) => [p.slug, p]));
  await ensureWeeklyUpdateReminder();
  // Where an entry's heading links: its project, or the weekly updates for one that has none.
  const homeOf = (slug: string) => (slug === GENERAL_SLUG ? "/weekly-updates" : `/projects/${slug}`);
  const named = <T extends { slug: string }>(rows: T[]) =>
    rows.flatMap((e) => {
      if (e.slug === GENERAL_SLUG) return [{ ...e, projectName: GENERAL_LABEL }];
      const project = bySlug.get(e.slug);
      return project && project.status !== "archived" ? [{ ...e, projectName: project.name }] : [];
    });

  // "Skip today" lasts for the day it was pressed. An older skip is dropped
  // here (not in the vault) so the entry is back on the list the next morning.
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  const open: NeedsYouItem[] = named(await listOpenNeedsYou().catch(() => [])).map((e) =>
    e.decision?.answer === "skipped" && new Date(e.decision.at).getTime() < startOfToday
      ? { ...e, decision: undefined }
      : e,
  );
  const done = named(await listRecentlyClearedByAgent(24).catch(() => []));

  const today = localToday();
  const hidden = open
    .filter((e) => isHidden(e, today))
    .sort((a, b) => (a.hidden_until ?? "").localeCompare(b.hidden_until ?? ""));
  const shown = open.filter((e) => !isHidden(e, today));
  const waitingToRun = shown.filter((e) => hasCurrentDecision(e) && e.decision?.answer !== "skipped");
  const skipped = shown.filter((e) => hasCurrentDecision(e) && e.decision?.answer === "skipped");
  const todo = shown.filter((e) => !hasCurrentDecision(e));

  // Replies owed and anything due today or overdue lead the list. The
  // rest is grouped by the kind of answer it needs, longest-waiting first.
  const bySince = (a: NeedsYouItem, b: NeedsYouItem) => a.since.localeCompare(b.since);
  const urgent = todo
    .filter((e) => isUrgent(e, today))
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "reply-owed" ? -1 : 1;
      return (a.due ?? a.since).localeCompare(b.due ?? b.since);
    });
  const calm = todo.filter((e) => !isUrgent(e, today)).sort(bySince);
  const groups: Array<{ id: string; title: string; hint?: string; items: NeedsYouItem[] }> = [
    { id: "first", title: "Do first", hint: "Replies owed, and anything due", items: urgent },
    { id: "yes", title: "Quick yes", hint: "I do it once you approve", items: calm.filter((e) => e.proposal?.mode === "approve") },
    { id: "draft", title: "Draft to read", hint: "You send it yourself", items: calm.filter((e) => e.proposal?.mode === "draft") },
    { id: "call", title: "Your call", hint: "Only you can decide", items: calm.filter((e) => e.proposal?.mode === "you") },
    { id: "none", title: "Nothing prepared yet", hint: "The next check prepares these", items: calm.filter((e) => !e.proposal) },
  ].filter((g) => g.items.length > 0);
  const later = [...skipped, ...hidden];

  // The item in the reading pane: the one asked for, or the first still to do.
  const keyOf = (e: NeedsYouItem) => `${e.slug}:${e.id}`;
  const order = groups.flatMap((g) => g.items);
  const selected =
    [...order, ...waitingToRun].find((e) => keyOf(e) === wanted) ?? order[0] ?? waitingToRun[0] ?? null;
  // Where an answer leads: the next item still to do, so the list can be worked top to bottom.
  const position = selected ? order.findIndex((e) => keyOf(e) === keyOf(selected)) : -1;
  const next = position >= 0 ? (order[position + 1] ?? order[position - 1] ?? null) : (order[0] ?? null);
  const after = next ? `/today?item=${encodeURIComponent(keyOf(next))}` : "/today";
  const selectedAnswered = selected ? hasCurrentDecision(selected) : false;
  // An approval to post covers the saved draft as it stands, so show it.
  const postingWeek =
    selected && selected.slug === GENERAL_SLUG && isPostingProposal(selected) ? reminderWeek(selected) : null;
  const postingText = postingWeek
    ? ((await vault.readWeeklyUpdate(postingWeek).catch(() => null))?.body.trim() ?? null)
    : null;

  const dateLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const parts = [
    todo.length === 0 ? "Nothing left to do today" : `${todo.length} to do`,
    urgent.length > 0 ? `${urgent.length} urgent` : null,
    waitingToRun.length > 0 ? `${waitingToRun.length} answered` : null,
    later.length > 0 ? `${later.length} for later` : null,
  ].filter(Boolean);
  const subtitle = `${dateLabel} · ${parts.join(" · ")}`;

  const row = (e: NeedsYouItem) => {
    const current = selected ? keyOf(e) === keyOf(selected) : false;
    return (
      <li key={keyOf(e)}>
        <Link
          href={`/today?item=${encodeURIComponent(keyOf(e))}`}
          scroll={false}
          aria-current={current ? "true" : undefined}
          className={cn(
            "focus-visible:ring-ring block rounded-lg px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2",
            current ? "bg-secondary" : "hover:bg-muted",
          )}
        >
          <span className="block font-medium">{e.proposal?.summary ?? e.text}</span>
          <span className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <span>{e.projectName}</span>
            {e.kind === "reply-owed" ? (
              <Badge>
                <MailQuestion />
                Reply owed
              </Badge>
            ) : null}
            {e.due ? <DueBadge due={e.due} /> : null}
            <WaitingBadge since={e.since} />
          </span>
        </Link>
      </li>
    );
  };

  return (
    <>
      <AppHeader title="Today" subtitle={subtitle} />
      <PageShell className="max-w-[2000px] gap-4 py-4">
        {open.length === 0 && done.length === 0 ? (
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardTitle className="text-base">Nothing is waiting on you</CardTitle>
              <CardDescription>
                The morning check runs on weekdays at 8:30. To run it now, say “run the needs-you check” in a thread.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {selected ? (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(300px,2fr)_minmax(0,3fr)]">
            <nav aria-label="Waiting on you" className="flex flex-col gap-5">
              {groups.map((g) => (
                <section key={g.id}>
                  <h2 className="flex items-baseline gap-2 px-3 pb-1">
                    <span className="font-serif text-lg font-semibold">{g.title}</span>
                    <span className="text-muted-foreground font-mono text-xs">{g.items.length}</span>
                    {g.hint ? <span className="text-muted-foreground text-xs font-medium">{g.hint}</span> : null}
                  </h2>
                  <ul className="flex flex-col gap-0.5">{g.items.map(row)}</ul>
                </section>
              ))}
              {waitingToRun.length > 0 ? (
                <details className="group" open={selectedAnswered ? true : undefined}>
                  <summary className="focus-visible:ring-ring flex cursor-pointer list-none items-baseline gap-2 rounded-md px-3 pb-1 focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="text-muted-foreground size-4 self-center transition-transform group-open:rotate-90" />
                    <span className="font-serif text-lg font-semibold">Answered, waiting to run</span>
                    <span className="text-muted-foreground font-mono text-xs">{waitingToRun.length}</span>
                  </summary>
                  <ul className="flex flex-col gap-0.5">{waitingToRun.map(row)}</ul>
                </details>
              ) : null}
            </nav>

            <div className="flex flex-col gap-4 lg:sticky lg:top-[4.5rem]">
              <Card className="gap-5">
                <CardContent className="flex flex-col gap-5">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Link href={homeOf(selected.slug)} className="text-primary font-medium hover:underline">
                        {selected.projectName}
                      </Link>
                      {selected.kind === "reply-owed" ? (
                        <Badge>
                          <MailQuestion />
                          Reply owed
                        </Badge>
                      ) : null}
                      {selected.due ? <DueBadge due={selected.due} /> : null}
                      <WaitingBadge since={selected.since} />
                    </div>
                    <h2 className="font-serif text-2xl font-semibold leading-8 text-balance">
                      {selected.proposal?.summary ?? selected.text}
                    </h2>
                    {selected.proposal ? <p className="max-w-3xl text-base leading-6">{selected.text}</p> : null}
                    <p className="text-sm">
                      <SourceLink item={selected} />
                    </p>
                  </div>

                  {selected.proposal ? (
                    <div className="max-w-3xl">
                      {selected.proposal.mode === "draft" ? (
                        <p className="text-muted-foreground text-sm">
                          Nothing here sends this draft. You send it yourself once you are happy with it.
                        </p>
                      ) : null}
                      {postingText ? (
                        <div className="border-border mb-3 rounded-md border p-4">
                          <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
                            The saved draft, as it would be posted
                          </p>
                          <Markdown source={postingText} className="text-sm" />
                        </div>
                      ) : null}
                      <Proposal item={selected} showSummary={false} after={after} />
                    </div>
                  ) : (
                    <p className="text-muted-foreground max-w-3xl text-sm">
                      Nothing is prepared for this yet. The morning check prepares a proposal, or ask for one in a
                      thread.
                    </p>
                  )}

                  <div className="border-border flex flex-wrap items-start gap-1 border-t pt-4 has-[[data-later-open]]:flex-col">
                    <NeedsYouLater slug={selected.slug} id={selected.id} />
                    <form action={clearNeedsYouByHand}>
                      <input type="hidden" name="slug" value={selected.slug} />
                      <input type="hidden" name="id" value={selected.id} />
                      <input type="hidden" name="after" value={after} />
                      <Button type="submit" size="sm" variant="ghost">
                        Done, clear it
                      </Button>
                    </form>
                    {next && !selectedAnswered ? (
                      <Button asChild size="sm" variant="ghost" className="ml-auto">
                        <Link href={after} scroll={false}>
                          Next
                          <ChevronRight />
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center gap-3 px-1 text-sm">
                <span>
                  <strong>{waitingToRun.length} answered.</strong>{" "}
                  <span className="text-muted-foreground">Nothing runs until you say so in a thread.</span>
                </span>
                {waitingToRun.length > 0 ? (
                  <CopyTextButton text="run my approvals" label="Copy “run my approvals”" variant="ghost" />
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="grid items-start gap-4 xl:grid-cols-2">
        {later.length > 0 ? (
          <Card className="gap-3 py-4">
            <CardContent>
              <details className="group">
                <summary className="focus-visible:ring-ring flex cursor-pointer list-none items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="text-muted-foreground size-4 transition-transform group-open:rotate-90" />
                  <span className="font-serif text-lg font-semibold">Later</span>
                  <span className="text-muted-foreground text-sm">{later.length}</span>
                  <span className="text-muted-foreground text-sm">· still open, out of the way until their day</span>
                </summary>
                <div className="mt-4">
                  <NeedsYouLaterList items={later} />
                </div>
              </details>
            </CardContent>
          </Card>
        ) : null}

        {done.length > 0 ? (
          <Card className="gap-3 py-4">
            <CardContent>
              <details className="group">
                <summary className="focus-visible:ring-ring flex cursor-pointer list-none items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="text-muted-foreground size-4 transition-transform group-open:rotate-90" />
                  <span className="font-serif text-lg font-semibold">Done for you</span>
                  <span className="text-muted-foreground text-sm">{done.length}</span>
                  <span className="text-muted-foreground text-sm">· closed by an agent in the last 24 hours</span>
                </summary>
              <ul className="divide-border mt-4 divide-y text-sm">
                {done.map((e) => (
                  <li key={`${e.slug}:${e.id}`} className="py-2.5 first:pt-0 last:pb-0">
                    <Link href={homeOf(e.slug)} className="font-medium hover:underline">
                      {e.projectName}
                    </Link>
                    <span className="text-muted-foreground"> · {e.text}</span>
                    {e.cleared_note || e.cleared_url || e.url ? (
                      <p className="mt-0.5">
                        {e.cleared_note}{" "}
                        {(e.cleared_url ?? e.url) ? (
                          <a
                            href={e.cleared_url ?? e.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary inline-flex items-center gap-1 hover:underline"
                          >
                            {e.cleared_url ? "Check it" : (e.source ?? "Open")}
                            <ExternalLink className="size-3" />
                          </a>
                        ) : null}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
              </details>
            </CardContent>
          </Card>
        ) : null}
        </div>
      </PageShell>
    </>
  );
}
