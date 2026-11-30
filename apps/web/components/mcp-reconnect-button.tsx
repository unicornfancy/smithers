"use client";

import { Loader2, Plug } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { reconnectMcpSourceAction } from "@/app/settings/actions";
import { Button } from "@/components/ui/button";

/**
 * Kicks off the user-initiated OAuth reconnect for a flagged MCP
 * source. The browser login window opens while the action runs; we
 * wait (up to 3 minutes) for the flow to complete.
 */
export function McpReconnectButton({
  source,
}: {
  source: "context-a8c" | "fathom";
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      className="gap-1.5"
      onClick={() =>
        startTransition(async () => {
          const result = await reconnectMcpSourceAction(source);
          if (result.ok) {
            toast.success(`${source} reconnected`);
          } else {
            toast.error(result.message);
          }
          router.refresh();
        })
      }
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Plug className="size-3.5" />
      )}
      {pending ? "Waiting for login…" : "Reconnect"}
    </Button>
  );
}
