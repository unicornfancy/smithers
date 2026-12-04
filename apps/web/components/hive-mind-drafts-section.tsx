import { FileText } from "lucide-react";
import type { HiveMindDraft } from "@smithers/vault";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface Props {
  drafts: HiveMindDraft[];
}

export function HiveMindDraftsSection({ drafts }: Props) {
  if (drafts.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="size-4 text-muted-foreground" />
          Hive-Mind drafts
          <span className="text-muted-foreground text-xs font-normal">· {drafts.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {drafts.map((d) => (
            <li key={d.filename} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-sm font-medium leading-snug truncate">
                  {d.frontmatter.title ?? d.filename.replace(/\.md$/, "")}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {d.frontmatter.date ? (
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {d.frontmatter.date}
                    </span>
                  ) : null}
                  {d.frontmatter.type ? (
                    <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-xs uppercase tracking-wide">
                      {d.frontmatter.type}
                    </span>
                  ) : null}
                  {d.frontmatter.status ? (
                    <DraftStatusBadge status={d.frontmatter.status} />
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function DraftStatusBadge({ status }: { status: string }) {
  const lower = status.toLowerCase();
  const styles: Record<string, string> = {
    draft: "bg-muted text-muted-foreground",
    "in-progress": "bg-secondary text-primary",
    review: "bg-warning-soft text-warning",
    approved: "bg-success-soft text-success",
    sent: "bg-success-soft text-success",
  };
  return (
    <span className={cn(
      "rounded px-1.5 py-0.5 text-xs font-medium uppercase tracking-wide",
      styles[lower] ?? "bg-muted text-muted-foreground",
    )}>
      {status}
    </span>
  );
}
