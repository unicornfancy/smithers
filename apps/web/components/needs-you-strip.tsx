import Link from "next/link";
import { ExternalLink, MailQuestion, UserRound } from "lucide-react";

import { clearNeedsYouByHand } from "@/app/projects/needs-you-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { NeedsYouEntry } from "@/lib/server/needs-you";

const DAY_MS = 86_400_000;

/** Same thresholds and pill colours as the summary freshness badge: fine through day 5, ageing through day 14, overdue from day 15. */
function waiting(since: string): { label: string; className: string } {
  const days = Math.max(0, Math.floor((Date.now() - new Date(`${since}T00:00:00`).getTime()) / DAY_MS));
  const label = days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`;
  const className =
    days <= 5
      ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
      : days <= 14
        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
  return { label, className };
}

export interface NeedsYouRow extends NeedsYouEntry {
  slug: string;
  projectName: string;
}

/** What is waiting on Katie across every project. Agents fill it; she can clear a row by hand. */
export function NeedsYouStrip({ rows }: { rows: NeedsYouRow[] }) {
  if (rows.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="text-muted-foreground">
            <UserRound className="size-4" />
          </span>
          Needs you
          <span className="text-muted-foreground ml-1 text-sm font-normal">{rows.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="divide-border divide-y">
          {rows.map((row) => {
            const wait = waiting(row.since);
            return (
              <li key={`${row.slug}:${row.id}`} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                <span
                  className={`mt-0.5 w-16 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-medium ${wait.className}`}
                  title={`Waiting since ${row.since}`}
                >
                  {wait.label}
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <Link href={`/projects/${row.slug}`} className="font-medium hover:underline">
                      {row.projectName}
                    </Link>
                    {row.kind === "reply-owed" ? (
                      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                        <MailQuestion className="size-3.5" />
                        Reply owed
                      </span>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground mt-0.5">
                    {row.text}{" "}
                    {row.url ? (
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-foreground inline-flex items-center gap-1 hover:underline"
                      >
                        {row.source ?? "Open"}
                        <ExternalLink className="size-3" />
                      </a>
                    ) : null}
                  </p>
                </div>
                <form action={clearNeedsYouByHand}>
                  <input type="hidden" name="slug" value={row.slug} />
                  <input type="hidden" name="id" value={row.id} />
                  <Button type="submit" size="sm" variant="ghost">
                    Clear
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
