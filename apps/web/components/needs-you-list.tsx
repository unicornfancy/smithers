import Link from "next/link";
import { CalendarClock, Check, ExternalLink, EyeOff } from "lucide-react";

import {
  answerNeedsYouProposal,
  hideNeedsYouUntil,
} from "@/app/projects/needs-you-actions";
import { Markdown } from "@/components/markdown";
import { NeedsYouAnswerForm } from "@/components/needs-you-answer-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { encodeDraftIdForUrl } from "@/lib/draft-id-url";
import type { NeedsYouEntry } from "@/lib/server/needs-you";

const DAY_MS = 86_400_000;

export interface NeedsYouItem extends NeedsYouEntry {
  slug: string;
  projectName: string;
}

/** Fine through day 5, ageing through day 14, overdue from day 15: the same steps as summary freshness. */
export function WaitingBadge({ since }: { since: string }) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(`${since}T00:00:00`).getTime()) / DAY_MS));
  const label = days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`;
  const variant = days <= 5 ? "success" : days <= 14 ? "warning" : "destructive";
  return (
    <Badge variant={variant} title={`Waiting since ${since}`}>
      {label}
    </Badge>
  );
}

export function answered(item: NeedsYouItem): boolean {
  return Boolean(
    item.proposal && item.decision && item.decision.proposal_at === item.proposal.prepared_at,
  );
}

export const ANSWER_LABEL = {
  approved: "Approved",
  changes: "Sent back",
  skipped: "Skipped",
} as const;

/** The badge text for an answer: the option picked, or the kind of answer. */
export function answerLabel(decision: { answer: keyof typeof ANSWER_LABEL; choice?: string }): string {
  return decision.choice ? `Chose: ${decision.choice}` : ANSWER_LABEL[decision.answer];
}

function Hidden({ item }: { item: NeedsYouItem }) {
  return (
    <>
      <input type="hidden" name="slug" value={item.slug} />
      <input type="hidden" name="id" value={item.id} />
    </>
  );
}

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Due today or overdue reads as urgent; a later day is plain. */
export function DueBadge({ due }: { due: string }) {
  const today = localToday();
  if (due > today) {
    return (
      <Badge variant="secondary">
        <CalendarClock />
        Due {shortDay(due)}
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <CalendarClock />
      {due === today ? "Due today" : `Overdue since ${shortDay(due)}`}
    </Badge>
  );
}

/** What kind of answer the entry is waiting for, in two words. */
export const MODE_LABEL = {
  approve: "Your yes",
  draft: "Draft to send",
  you: "Your call",
} as const;

export function SourceLink({ item }: { item: NeedsYouItem }) {
  if (!item.url) return null;
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className="text-primary inline-flex items-center gap-1 hover:underline"
    >
      {item.source ?? "Open"}
      <ExternalLink className="size-3" />
    </a>
  );
}

/** Entries hidden until a day, or skipped for today: one line each with a way back. */
export function NeedsYouLaterList({ items }: { items: NeedsYouItem[] }) {
  return (
    <ul className="divide-border divide-y text-sm">
      {items.map((item) => (
        <li key={`${item.slug}:${item.id}`} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
          <EyeOff className="text-muted-foreground mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <Link href={`/projects/${item.slug}`} className="font-medium hover:underline">
              {item.projectName}
            </Link>
            <span className="text-muted-foreground"> · {item.proposal?.summary ?? item.text}</span>
            <p className="text-muted-foreground mt-0.5 text-[13px]">
              {item.hidden_until && item.hidden_until > localToday()
                ? `Back ${shortDay(item.hidden_until)}`
                : "Skipped today, back tomorrow"}
              {item.hidden_note ? ` · ${item.hidden_note}` : null}
            </p>
          </div>
          <form
            action={
              item.hidden_until && item.hidden_until > localToday()
                ? hideNeedsYouUntil.bind(null, "now")
                : answerNeedsYouProposal.bind(null, "undo")
            }
          >
            <Hidden item={item} />
            <Button type="submit" size="sm" variant="ghost">
              Show now
            </Button>
          </form>
        </li>
      ))}
    </ul>
  );
}

export function Proposal({
  item,
  showSummary = true,
  after,
}: {
  item: NeedsYouItem;
  showSummary?: boolean;
  /** Passed to the answer form: where the Today page goes once this is answered. */
  after?: string;
}) {
  const proposal = item.proposal;
  if (!proposal) return null;
  const decided = answered(item) ? item.decision : undefined;
  return (
    <div className="bg-muted mt-3 rounded-md p-3">
      {showSummary ? <p className="text-sm font-medium">{proposal.summary}</p> : null}
      {proposal.detail ? (
        <Markdown
          source={proposal.detail}
          className={showSummary ? "text-muted-foreground mt-2 text-sm" : "text-muted-foreground text-sm"}
        />
      ) : null}
      {proposal.draft_id ? (
        <p className="mt-2 text-sm">
          <Link
            href={`/drafts/${encodeDraftIdForUrl(proposal.draft_id)}`}
            className="text-primary hover:underline"
          >
            Review draft
          </Link>
        </p>
      ) : null}

      {decided ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={decided.answer === "skipped" ? "secondary" : "default"}>
            {decided.answer === "approved" ? <Check /> : null}
            {answerLabel(decided)}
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
        <NeedsYouAnswerForm
          slug={item.slug}
          id={item.id}
          canApprove={proposal.mode === "approve"}
          after={after}
          options={proposal.options}
        />
      )}
    </div>
  );
}

