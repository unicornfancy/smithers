import * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-muted/30 flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center",
        className,
      )}
    >
      <h3 className="text-foreground text-base font-semibold">{title}</h3>
      <p className="text-muted-foreground max-w-md text-sm">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function VaultMissingNotice({ vaultPath }: { vaultPath: string }) {
  return (
    <div className="bg-warning-soft text-warning border-warning/30 flex flex-col gap-1 rounded-md border px-4 py-3 text-sm">
      <p className="font-medium">Vault not found</p>
      <p className="text-warning text-xs">
        Smithers couldn't find a vault at{" "}
        <code className="bg-warning-soft rounded px-1 py-0.5 text-xs">
          {vaultPath}
        </code>
        .{" "}
        <Link
          href="/setup"
          className="underline-offset-2 hover:underline font-medium"
        >
          Run the setup wizard
        </Link>{" "}
        to point at the right folder.
      </p>
    </div>
  );
}
