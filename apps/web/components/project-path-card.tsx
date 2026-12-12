import { ChevronRight, ExternalLink } from "lucide-react";

import { clearNeedsYouByHand, moveItemToStep } from "@/app/projects/needs-you-actions";
import {
  ANSWER_LABEL,
  DueBadge,
  MODE_LABEL,
  Proposal,
  SourceLink,
  WaitingBadge,
  answered,
  type NeedsYouItem,
} from "@/components/needs-you-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { groupByOwner, type PathItem, type PathStep, type ProjectPath } from "@/lib/project-path";
import { cn } from "@/lib/utils";

type Item = PathItem<NeedsYouItem>;

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The dot on the line: filled when done, ringed when under way, hollow when not started. */
function Dot({ status }: { status: PathStep["status"] | "folded" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mt-1.5 size-3 shrink-0 rounded-full",
        status === "done" && "bg-primary",
        status === "active" && "bg-clay ring-secondary ring-4",
        status === "todo" && "bg-card ring-muted-foreground ring-2 ring-inset",
        status === "folded" && "bg-muted-foreground/40",
      )}
    />
  );
}

const STATUS_TEXT = { done: "Done", active: "Now", todo: "Not started" } as const;

function Who({ item, show = true }: { item: Item; show?: boolean }) {
  if (!show) return null;
  return (
    <span className={cn("w-28 shrink-0 truncate", item.mine ? "font-semibold" : "text-muted-foreground")}>
      {item.who}
    </span>
  );
}

function MoveToStep({
  slug,
  kind,
  id,
  stepNames,
  linked,
}: {
  slug: string;
  kind: "needs" | "waiting";
  id: string;
  stepNames: string[];
  /** True when a Linear link is what currently places the item. */
  linked: boolean;
}) {
  if (stepNames.length === 0) return null;
  const selectId = `move-${kind}-${id}`;
  return (
    <form action={moveItemToStep} className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <label htmlFor={selectId} className="text-muted-foreground">
        Move to step
      </label>
      <select
        id={selectId}
        name="step"
        defaultValue=""
        required
        className="bg-card focus-visible:ring-ring h-8 rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2"
      >
        <option value="" disabled>
          Choose a step
        </option>
        {stepNames.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
        <option value="__none">Everything else</option>
        {linked ? null : <option value="__auto">Wherever its link puts it</option>}
      </select>
      <Button type="submit" size="sm" variant="ghost">
        Move
      </Button>
    </form>
  );
}

function IssueRow({
  item,
  nested = false,
  showWho = true,
}: {
  item: Item & { kind: "issue" };
  nested?: boolean;
  showWho?: boolean;
}) {
  return (
    <li className={nested ? "py-1.5" : "py-2.5"}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1 text-sm">
        <Who item={item} show={showWho} />
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          className="hover:text-primary min-w-0 flex-1 basis-48 hover:underline"
        >
          {item.text}
          <ExternalLink className="text-muted-foreground ml-1 inline size-3 align-baseline" />
        </a>
        <span className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-2 text-[13px]">
          {item.stateName}
          {item.due ? <DueBadge due={item.due} /> : null}
          {item.started ? <WaitingBadge since={item.since} /> : null}
        </span>
      </div>
      {item.children.length > 0 || item.idleChildren.length > 0 ? (
        <ul className="border-border mt-1 ml-1 border-l pl-4">
          {item.children.map((child) => (
            <IssueRow key={child.key} item={child} nested />
          ))}
          {item.idleChildren.length > 0 ? (
            <li className="text-muted-foreground py-1.5 text-[13px]">
              Not picked up: {joinNames(item.idleChildren)}
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

function NeedsRow({
  item,
  stepNames,
  showWho,
}: {
  item: Item & { kind: "needs" };
  stepNames: string[];
  showWho: boolean;
}) {
  const entry = item.entry;
  const decided = answered(entry) ? entry.decision : undefined;
  return (
    <li className="flex flex-wrap items-start gap-2 py-2.5">
      <details className="group min-w-0 flex-1 text-sm">
        <summary className="focus-visible:ring-ring flex cursor-pointer list-none flex-wrap items-start gap-x-3 gap-y-1 rounded-md focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
          <Who item={item} show={showWho} />
          <span className="min-w-0 flex-1 basis-48">
            <ChevronRight className="text-muted-foreground mr-1 inline size-4 align-text-bottom transition-transform group-open:rotate-90" />
            <span className="font-medium">{entry.proposal?.summary ?? entry.text}</span>
          </span>
          <span className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-2 text-[13px]">
            {decided ? (
              <Badge variant={decided.answer === "skipped" ? "secondary" : "default"}>
                {ANSWER_LABEL[decided.answer]}
              </Badge>
            ) : (
              <span>{entry.proposal ? MODE_LABEL[entry.proposal.mode] : "Nothing prepared yet"}</span>
            )}
            {entry.due ? <DueBadge due={entry.due} /> : null}
            <WaitingBadge since={entry.since} />
          </span>
        </summary>
        <div className={cn("mt-2", showWho ? "sm:pl-[7.75rem]" : "pl-5")}>
          <p className="text-muted-foreground">
            {entry.proposal ? <>{entry.text} </> : null}
            <SourceLink item={entry} />
          </p>
          <Proposal item={entry} showSummary={false} />
          <MoveToStep
            slug={entry.slug}
            kind="needs"
            id={entry.id}
            stepNames={stepNames}
            linked={item.placedBy === "link"}
          />
        </div>
      </details>
      <form action={clearNeedsYouByHand}>
        <input type="hidden" name="slug" value={entry.slug} />
        <input type="hidden" name="id" value={entry.id} />
        <Button type="submit" size="sm" variant="ghost">
          Done
        </Button>
      </form>
    </li>
  );
}

function WaitingRow({
  item,
  slug,
  stepNames,
  showWho,
}: {
  item: Item & { kind: "waiting" };
  slug: string;
  stepNames: string[];
  showWho: boolean;
}) {
  const waiting = item.item;
  return (
    <li className="py-2.5">
      <details className="group text-sm">
        <summary className="focus-visible:ring-ring flex cursor-pointer list-none flex-wrap items-start gap-x-3 gap-y-1 rounded-md focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
          <Who item={item} show={showWho} />
          <span className="min-w-0 flex-1 basis-48">
            <ChevronRight className="text-muted-foreground mr-1 inline size-4 align-text-bottom transition-transform group-open:rotate-90" />
            {waiting.text}
          </span>
          {item.since ? <WaitingBadge since={item.since} /> : null}
        </summary>
        <div className={cn("mt-2", showWho ? "sm:pl-[7.75rem]" : "pl-5")}>
          {waiting.url ? (
            <a
              href={waiting.url}
              target="_blank"
              rel="noreferrer"
              className="text-primary inline-flex items-center gap-1 hover:underline"
            >
              {waiting.source ?? "Open"}
              <ExternalLink className="size-3" />
            </a>
          ) : waiting.source ? (
            <span className="text-muted-foreground">{waiting.source}</span>
          ) : null}
          <MoveToStep
            slug={slug}
            kind="waiting"
            id={waiting.id}
            stepNames={stepNames}
            linked={item.placedBy === "link"}
          />
        </div>
      </details>
    </li>
  );
}

function Items({
  items,
  slug,
  stepNames,
  showWho = true,
}: {
  items: Item[];
  slug: string;
  stepNames: string[];
  /** False when the list already sits under the person's name. */
  showWho?: boolean;
}) {
  return (
    <ul className="divide-border divide-y">
      {items.map((item) =>
        item.kind === "issue" ? (
          <IssueRow key={item.key} item={item} showWho={showWho} />
        ) : item.kind === "needs" ? (
          <NeedsRow key={item.key} item={item} stepNames={stepNames} showWho={showWho} />
        ) : (
          <WaitingRow key={item.key} item={item} slug={slug} stepNames={stepNames} showWho={showWho} />
        ),
      )}
    </ul>
  );
}

/**
 * The line under a step's items: which of its issues nobody has picked up.
 * The team's project template makes one issue per step with the step's own
 * name; naming that back ("Design: not picked up: Design") says nothing, so
 * it is left out.
 */
function StepFootnote({ step }: { step: PathStep<NeedsYouItem> }) {
  const named = step.idle.filter((title) => title.trim().toLowerCase() !== step.name.trim().toLowerCase());
  if (named.length > 0) {
    return <p className="text-muted-foreground mt-1 text-[13px]">Not picked up: {joinNames(named)}</p>;
  }
  if (step.items.length > 0) return null;
  return (
    <p className="text-muted-foreground mt-1 text-[13px]">
      {step.status === "done" ? "Nothing open." : "Nothing started yet."}
    </p>
  );
}

/** One row on the line: a dot, a rule down to the next row, and the content. */
function Rail({
  status,
  last,
  children,
}: {
  status: PathStep["status"] | "folded";
  last: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="flex flex-col items-center gap-2">
        <Dot status={status} />
        {last ? null : <span className="bg-border w-0.5 flex-1" />}
      </span>
      <div className={cn("min-w-0 flex-1", last ? "pb-0" : "pb-6")}>{children}</div>
    </li>
  );
}

export function ProjectPathCard({
  path,
  slug,
  title,
  launchDate,
  notice,
  linearUrl,
}: {
  path: ProjectPath<NeedsYouItem>;
  slug: string;
  /** "What has to happen before launch" or "What has to happen next". */
  title: string;
  /** The project's target date, shown on the Launch step when the step has no date of its own. */
  launchDate: string | null;
  /** Why there are no steps, when there are none. */
  notice: string | null;
  linearUrl: string | null;
}) {
  const hasOther = path.other.length > 0;
  const rows =
    (path.doneSteps.length > 0 ? 1 : 0) +
    (path.unmarkedSteps.length > 0 ? 1 : 0) +
    path.steps.length +
    (hasOther ? 1 : 0);
  let row = 0;
  const isLast = () => {
    row += 1;
    return row === rows;
  };

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {notice ? <p className="text-muted-foreground mb-4 text-sm">{notice}</p> : null}

        {path.mode === "owners" ? (
          path.other.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nothing is open.</p>
          ) : (
            <div className="flex flex-col gap-5">
              {groupByOwner(path.other).map((group) => (
                <section key={group.who}>
                  <h3 className="font-serif text-lg font-semibold">{group.who}</h3>
                  <Items items={group.items} slug={slug} stepNames={path.stepNames} showWho={false} />
                </section>
              ))}
            </div>
          )
        ) : (
          <ol>
            {path.doneSteps.length > 0 ? (
              <Rail status="done" last={isLast()}>
                <h3 className="font-serif text-lg font-semibold">{joinNames(path.doneSteps)}, done</h3>
              </Rail>
            ) : null}
            {path.unmarkedSteps.length > 0 ? (
              <Rail status="folded" last={isLast()}>
                <p className="text-muted-foreground text-sm">
                  Not marked done in Linear: {joinNames(path.unmarkedSteps)}.{" "}
                  {linearUrl ? (
                    <a href={linearUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      Open the project in Linear
                    </a>
                  ) : null}
                </p>
              </Rail>
            ) : null}
            {path.steps.map((step) => {
              const date = step.targetDate ?? (step.name.toLowerCase() === "launch" ? launchDate : null);
              return (
                <Rail key={step.id} status={step.status} last={isLast()}>
                  <div className="flex flex-wrap items-baseline gap-x-4">
                    <h3 className="font-serif text-lg font-semibold">{step.name}</h3>
                    <span className="text-muted-foreground text-xs font-medium">
                      {STATUS_TEXT[step.status]}
                      {date ? ` · ${shortDay(date)}` : ""}
                    </span>
                  </div>
                  {step.items.length > 0 ? (
                    <Items items={step.items} slug={slug} stepNames={path.stepNames} />
                  ) : null}
                  <StepFootnote step={step} />
                </Rail>
              );
            })}
            {hasOther ? (
              <Rail status="folded" last={isLast()}>
                <h3 className="font-serif text-lg font-semibold">Everything else</h3>
                <Items items={path.other} slug={slug} stepNames={path.stepNames} />
              </Rail>
            ) : null}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
