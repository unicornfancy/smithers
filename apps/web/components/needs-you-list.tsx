import Link from "next/link";
import { Check, ExternalLink, MailQuestion } from "lucide-react";

import { answerNeedsYouProposal, clearNeedsYouByHand } from "@/app/projects/needs-you-actions";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { NeedsYouEntry } from "@/lib/server/needs-you";

const DAY_MS = 86_400_000;

export interface NeedsYouItem extends NeedsYouEntry {
  slug: string;
  projectName: string;
}

/** Fine through day 5, ageing through day 14, overdue from day 15: the same steps as summary freshness. */
function WaitingBadge({ since }: { since: string }) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(`${since}T00:00:00`).getTime()) / DAY_MS));
  const label = days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`;
  const variant = days <= 5 ? "success" : days <= 14 ? "warning" : "destructive";
  return (
    <Badge variant={variant} title={`Waiting since ${since}`}>
      {label}
    </Badge>
  );
}

function answered(item: NeedsYouItem): boolean {
  return Boolean(
    item.proposal && item.decision && item.decision.proposal_at === item.proposal.prepared_at,
  );
}

const ANSWER_LABEL = {
  approved: "Approved",
  changes: "Sent back",
  skipped: "Skipped",
} as const;

function Hidden({ item }: { item: NeedsYouItem }) {
  return (
    <>
      <input type="hidden" name="slug" value={item.slug} />
      <input type="hidden" name="id" value={item.id} />
    </>
  );
}

function Proposal({ item }: { item: NeedsYouItem }) {
  const proposal = item.proposal;
  if (!proposal) return null;
  const decided = answered(item) ? item.decision : undefined;
  return (
    <div className="bg-muted mt-3 rounded-md p-3">
      <p className="text-sm font-medium">{proposal.summary}</p>
      {proposal.detail ? (
        <Markdown source={proposal.detail} className="text-muted-foreground mt-2 text-sm" />
      ) : null}

      {decided ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={decided.answer === "skipped" ? "secondary" : "default"}>
            {decided.answer === "approved" ? <Check /> : null}
            {ANSWER_LABEL[decided.answer]}
          </Badge>
          {decided.note ? <span className="text-muted-foreground">“{decided.note}”</span> : null}
          <form action={answerNeedsYouProposal.bind(null, "undo")} className="ml-auto">
            <Hidden item={item} />
            <Button type="submit" size="sm" variant="ghost">
              Undo answer
            </Button>
          </form>
        </div>
      ) : (
        <form className="mt-3">
          <Hidden item={item} />
          <label className="text-[13px] font-medium" htmlFor={`note-${item.slug}-${item.id}`}>
            Note (optional)
          </label>
          <textarea
            id={`note-${item.slug}-${item.id}`}
            name="note"
            rows={3}
            placeholder="Use Jan 20 instead of Jan 29, and drop the last sentence"
            className="bg-card focus-visible:ring-ring mt-1.5 block w-full resize-y rounded-lg px-3 py-2 text-sm leading-5 focus-visible:outline-none focus-visible:ring-2"
          />
          <p className="text-muted-foreground mt-1.5 text-xs">
            {proposal.mode === "approve"
              ? "Approve carries this out, with your note applied. Send back returns a revised proposal for another look first."
              : "Send back returns a revised version here. Nothing is sent from this page."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {proposal.mode === "approve" ? (
              <Button
                type="submit"
                formAction={answerNeedsYouProposal.bind(null, "approved")}
                size="sm"
                variant="secondary"
              >
                Approve
              </Button>
            ) : null}
            <Button
              type="submit"
              formAction={answerNeedsYouProposal.bind(null, "changes")}
              size="sm"
              variant={proposal.mode === "approve" ? "ghost" : "secondary"}
            >
              Send back for a new draft
            </Button>
            <Button
              type="submit"
              formAction={answerNeedsYouProposal.bind(null, "skipped")}
              size="sm"
              variant="ghost"
            >
              Skip today
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Open "needs you" entries as rows, each with the agent's proposal and Katie's answer. */
export function NeedsYouList({
  items,
  showProject = true,
}: {
  items: NeedsYouItem[];
  showProject?: boolean;
}) {
  return (
    <ul className="divide-border divide-y">
      {items.map((item) => (
        <li key={`${item.slug}:${item.id}`} className="py-4 first:pt-0 last:pb-0">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 w-16 shrink-0">
              <WaitingBadge since={item.since} />
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {showProject ? (
                  <Link href={`/projects/${item.slug}`} className="font-medium hover:underline">
                    {item.projectName}
                  </Link>
                ) : null}
                {item.kind === "reply-owed" ? (
                  <Badge>
                    <MailQuestion />
                    Reply owed
                  </Badge>
                ) : null}
              </div>
              <p className={showProject ? "text-muted-foreground mt-0.5" : undefined}>
                {item.text}{" "}
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary inline-flex items-center gap-1 hover:underline"
                  >
                    {item.source ?? "Open"}
                    <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </p>
              <Proposal item={item} />
            </div>
            <form action={clearNeedsYouByHand}>
              <Hidden item={item} />
              <Button type="submit" size="sm" variant="ghost">
                Clear
              </Button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
