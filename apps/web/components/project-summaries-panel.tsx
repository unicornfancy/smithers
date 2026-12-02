import { ClipboardList } from "lucide-react";

import { Markdown } from "@/components/markdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProjectSummary } from "@/lib/server/project-summaries";

const DAY_MS = 86_400_000;

/** Fresh through day 5, ageing through day 14, stale from day 15. Same pill colours as the project health badge. */
function freshness(generatedAt: string): { label: string; className: string } {
  const days = Math.max(0, Math.floor((Date.now() - new Date(generatedAt).getTime()) / DAY_MS));
  const age = days === 0 ? "today" : days === 1 ? "1 day old" : `${days} days old`;
  const date = new Date(generatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const className =
    days <= 5
      ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
      : days <= 14
        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300";
  return { label: `${date} · ${age}`, className };
}

/** Read-only view of what an agent last reported for this project. Refreshing happens by asking the agent. */
export function ProjectSummariesPanel({ summaries }: { summaries: ProjectSummary[] }) {
  if (summaries.length === 0) return null;
  return (
    <div className="space-y-3">
      {summaries.map((s) => {
        const fresh = freshness(s.generated_at);
        return (
          <Card key={s.kind}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="text-muted-foreground">
                  <ClipboardList className="size-4" />
                </span>
                {s.title}
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${fresh.className}`}
                >
                  {fresh.label}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Markdown source={s.body} />
              {s.sources.length > 0 ? (
                <p className="text-muted-foreground/70 mt-3 text-xs">
                  From: {s.sources.join(" · ")}
                </p>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
