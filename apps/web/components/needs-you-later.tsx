"use client";

import * as React from "react";

import { hideNeedsYouUntil } from "@/app/projects/needs-you-actions";
import { Button } from "@/components/ui/button";

function ymd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function inDays(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
}

/** The next Monday that is not today. */
function nextMonday(): Date {
  const d = new Date();
  const ahead = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + ahead);
  return d;
}

/**
 * "Later": hides one entry from the Today page until a day Katie picks.
 * The entry stays open and comes back on that day by itself.
 */
export function NeedsYouLater({ slug, id }: { slug: string; id: string }) {
  const [open, setOpen] = React.useState(false);
  const dateId = `later-${slug}-${id}`;

  if (!open) {
    return (
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Later
      </Button>
    );
  }

  const choices = [
    { label: "Tomorrow", day: ymd(inDays(1)) },
    { label: "Monday", day: ymd(nextMonday()) },
    { label: "In 2 weeks", day: ymd(inDays(14)) },
  ].filter((c, i, all) => all.findIndex((o) => o.day === c.day) === i);

  return (
    <form data-later-open className="bg-muted flex flex-wrap items-center gap-2 rounded-md p-2">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      <span className="text-[13px] font-medium">Hide until</span>
      {choices.map((c) => (
        <Button
          key={c.label}
          type="submit"
          size="sm"
          variant="secondary"
          formNoValidate
          formAction={hideNeedsYouUntil.bind(null, c.day)}
        >
          {c.label}
        </Button>
      ))}
      <label className="sr-only" htmlFor={dateId}>
        Another day
      </label>
      <input
        id={dateId}
        type="date"
        name="until"
        min={ymd(inDays(1))}
        required
        className="bg-card focus-visible:ring-ring h-8 rounded-md px-2 text-sm focus-visible:outline-none focus-visible:ring-2"
      />
      <Button type="submit" size="sm" variant="secondary" formAction={hideNeedsYouUntil.bind(null, "pick")}>
        Hide until this day
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
