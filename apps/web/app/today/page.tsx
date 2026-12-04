import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { NeedsYouList, type NeedsYouItem } from "@/components/needs-you-list";
import { PageShell } from "@/components/page-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  hasCurrentDecision,
  listOpenNeedsYou,
  listRecentlyClearedByAgent,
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

  const open: NeedsYouItem[] = named(await listOpenNeedsYou().catch(() => []));
  const done = named(await listRecentlyClearedByAgent(24).catch(() => []));

  const waitingToRun = open.filter((e) => hasCurrentDecision(e) && e.decision?.answer !== "skipped");
  const skipped = open.filter((e) => hasCurrentDecision(e) && e.decision?.answer === "skipped");
  const undecided = open.filter((e) => !hasCurrentDecision(e));
  const groups: Array<{ title: string; description: string; items: NeedsYouItem[] }> = [
    {
      title: "Needs your yes",
      description: "I can do these. Approve one and it is carried out the next time you say “run my approvals”.",
      items: undecided.filter((e) => e.proposal?.mode === "approve"),
    },
    {
      title: "Drafts to review",
      description: "Written for you to send. Nothing goes out from here.",
      items: undecided.filter((e) => e.proposal?.mode === "draft"),
    },
    {
      title: "Only you",
      description: "Decisions and asks that need a person.",
      items: undecided.filter((e) => e.proposal?.mode === "you"),
    },
    {
      title: "No proposal yet",
      description: "Waiting on you, with nothing prepared. The morning check fills these in.",
      items: undecided.filter((e) => !e.proposal),
    },
    {
      title: "Answered, waiting to run",
      description: "Say “run my approvals” in any thread and these are carried out.",
      items: waitingToRun,
    },
    { title: "Skipped today", description: "Still open. They come back tomorrow.", items: skipped },
  ];

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const subtitle =
    open.length === 0
      ? `${today} · Nothing is waiting on you`
      : `${today} · ${open.length} waiting on you${waitingToRun.length > 0 ? ` · ${waitingToRun.length} answered` : ""}`;

  return (
    <>
      <AppHeader title="Today" subtitle={subtitle} />
      <PageShell className="max-w-4xl">
        {open.length === 0 && done.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Nothing is waiting on you</CardTitle>
              <CardDescription>
                The morning check runs on weekdays at 8:30. To run it now, say “run the needs-you check” in a thread.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <Card key={g.title}>
              <CardHeader>
                <CardTitle className="text-lg">
                  {g.title}
                  <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">{g.items.length}</span>
                </CardTitle>
                <CardDescription>{g.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <NeedsYouList items={g.items} />
              </CardContent>
            </Card>
          ))}

        {done.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Done for you
                <span className="text-muted-foreground ml-2 font-sans text-sm font-normal">{done.length}</span>
              </CardTitle>
              <CardDescription>Closed by an agent in the last 24 hours.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-border divide-y text-sm">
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
            </CardContent>
          </Card>
        ) : null}
      </PageShell>
    </>
  );
}
