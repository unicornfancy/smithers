import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { NeedsYouLaterList, NeedsYouList, type NeedsYouItem } from "@/components/needs-you-list";
import { PageShell } from "@/components/page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  hasCurrentDecision,
  isHidden,
  isUrgent,
  listOpenNeedsYou,
  listRecentlyClearedByAgent,
  localToday,
} from "@/lib/server/needs-you";
import { requireConfiguredVault } from "@/lib/server/require-setup";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · Smithers" };

/**
 * The morning checkpoint. Everything here was prepared by an agent and
 * saved to the vault; the page only shows it and records Katie's answers.
 * Nothing on this page runs a job or writes outside the vault.
 */
export default async function TodayPage() {
  await requireConfiguredVault();
  const vault = await getVault();
  const projects = await vault.listProjects().catch(() => []);
  const bySlug = new Map(projects.map((p) => [p.slug, p]));
  const named = <T extends { slug: string }>(rows: T[]) =>
    rows.flatMap((e) => {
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

  // Replies owed and anything due today or overdue lead the page. The rest
  // is grouped by project, the project with the longest-waiting entry first.
  const urgent = todo
    .filter((e) => isUrgent(e, today))
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "reply-owed" ? -1 : 1;
      return (a.due ?? a.since).localeCompare(b.due ?? b.since);
    });
  const byProject = new Map<string, NeedsYouItem[]>();
  for (const e of todo) {
    if (isUrgent(e, today)) continue;
    byProject.set(e.slug, [...(byProject.get(e.slug) ?? []), e]);
  }
  const projectGroups = [...byProject.values()].sort((a, b) =>
    (a[0]?.since ?? "").localeCompare(b[0]?.since ?? ""),
  );
  const later = [...skipped, ...hidden];
  const hasLead = urgent.length > 0 || waitingToRun.length > 0;

  const dateLabel = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const parts = [
    todo.length === 0 ? "Nothing left to do today" : `${todo.length} to do`,
    urgent.length > 0 ? `${urgent.length} urgent` : null,
    waitingToRun.length > 0 ? `${waitingToRun.length} answered` : null,
    later.length > 0 ? `${later.length} for later` : null,
  ].filter(Boolean);
  const subtitle = `${dateLabel} · ${parts.join(" · ")}`;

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

        {/*
          Wide screens: "Do first" keeps the left column and the projects
          flow into one or two columns beside it, so most of the day's list
          is visible without scrolling. Narrow screens stack as before.
        */}
        <div className={hasLead ? "grid items-start gap-4 xl:grid-cols-2 min-[1800px]:grid-cols-3" : undefined}>
          {hasLead ? (
            <div className="flex flex-col gap-4">
        {urgent.length > 0 ? (
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardTitle className="text-base">
                Do first
                <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">{urgent.length}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <NeedsYouList items={urgent} compact />
            </CardContent>
          </Card>
        ) : null}

        {waitingToRun.length > 0 ? (
          <Card className="gap-3 py-4">
            <CardHeader>
              <CardTitle className="text-base">
                Answered, waiting to run
                <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">
                  {waitingToRun.length}
                </span>
              </CardTitle>
              <CardDescription>Say “run my approvals” in any thread.</CardDescription>
            </CardHeader>
            <CardContent>
              <NeedsYouList items={waitingToRun} compact />
            </CardContent>
          </Card>
        ) : null}

            </div>
          ) : null}
          <div
            className={
              hasLead
                ? "gap-4 min-[1800px]:col-span-2 min-[1800px]:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid"
                : "gap-4 xl:columns-2 min-[1800px]:columns-3 [&>*]:mb-4 [&>*]:break-inside-avoid"
            }
          >
        {projectGroups.map((items) => {
          const first = items[0];
          if (!first) return null;
          return (
            <Card key={first.slug} className="gap-3 py-4">
              <CardHeader>
                <CardTitle className="text-base">
                  <Link href={`/projects/${first.slug}`} className="hover:underline">
                    {first.projectName}
                  </Link>
                  <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">{items.length}</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <NeedsYouList items={items} showProject={false} compact />
              </CardContent>
            </Card>
          );
        })}

          </div>
        </div>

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
                    <Link href={`/projects/${e.slug}`} className="font-medium hover:underline">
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
