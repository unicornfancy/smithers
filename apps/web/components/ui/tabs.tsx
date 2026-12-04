import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Segmented pill tabs: a field-colored track with a raised pill for the
 * selected tab. Presentation only; the caller owns state, routing and
 * any keyboard handling, and passes `active` per trigger.
 */
function TabsList({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="tablist"
      data-slot="tabs-list"
      className={cn(
        "bg-muted inline-flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-[18px] p-[3px]",
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  active,
  ...props
}: React.ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-slot="tabs-trigger"
      data-state={active ? "active" : "inactive"}
      className={cn(
        "inline-flex h-[30px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0",
        active
          ? "bg-card text-foreground"
          : "text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { TabsList, TabsTrigger };
