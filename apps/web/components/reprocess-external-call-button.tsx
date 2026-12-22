"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { reprocessExternalCallAction } from "@/app/calls/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CALL_TYPE_HINTS,
  CALL_TYPE_OPTIONS,
  type CallType,
} from "@/lib/call-types";

interface Props {
  recordingId: string;
  size?: "sm" | "default";
  variant?: "default" | "outline" | "ghost";
  label?: string;
  /** Note format the call was last analysed with; preselected in the dialog. */
  callType?: CallType;
  /** Agenda saved with the note, used to prefill the dialog. */
  agenda?: string;
}

/**
 * Re-run the analyze agent on a previously-imported external call,
 * using the transcript stored inline in its saved Call Notes file.
 * Same recording_id → same file rewritten in place, so reprocess
 * doesn't leave orphan files behind.
 */
export function ReprocessExternalCallButton({
  recordingId,
  size = "sm",
  variant = "outline",
  label = "Reprocess",
  callType = "partner",
  agenda,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [agendaDraft, setAgendaDraft] = React.useState(agenda ?? "");
  const [typeDraft, setTypeDraft] = React.useState<CallType>(callType);

  async function run() {
    setPending(true);
    try {
      const res = await reprocessExternalCallAction({
        recording_id: recordingId,
        call_type: typeDraft,
        // Only a team call uses an agenda; other types leave the saved one alone.
        ...(typeDraft === "team" ? { agenda: agendaDraft.trim() } : {}),
      });
      if (!res.ok) {
        toast.error(res.message ?? res.reason);
        return;
      }
      toast.success("Reprocessed");
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  function handleClick() {
    setAgendaDraft(agenda ?? "");
    setTypeDraft(callType);
    setOpen(true);
  }

  return (
    <>
      <Button
        size={size}
        variant={variant}
        onClick={handleClick}
        disabled={pending}
        className="gap-1.5"
      >
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <RefreshCw className="size-3.5" />
        )}
        {label}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Reprocess call</DialogTitle>
            <DialogDescription>
              Re-runs the analysis on the saved transcript and replaces
              the current notes.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1">
            <span className="text-muted-foreground flex items-baseline gap-1.5 text-xs font-medium uppercase tracking-wide">
              Call type
              <span className="text-muted-foreground/70 font-normal normal-case">
                · {CALL_TYPE_HINTS[typeDraft]}
              </span>
            </span>
            <select
              value={typeDraft}
              onChange={(e) => setTypeDraft(e.target.value as CallType)}
              disabled={pending}
              className="border-transparent bg-muted focus-visible:bg-card focus-visible:ring-ring w-full rounded-md border px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-1"
            >
              {CALL_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {typeDraft === "team" ? (
            <label className="block space-y-1">
              <span className="text-muted-foreground flex items-baseline gap-1.5 text-xs font-medium uppercase tracking-wide">
                Agenda
                <span className="text-muted-foreground/70 font-normal normal-case">
                  · optional · notes follow its items and order
                </span>
              </span>
              <textarea
                value={agendaDraft}
                onChange={(e) => setAgendaDraft(e.target.value)}
                placeholder="Paste the agenda…"
                rows={10}
                disabled={pending}
                className="border-transparent bg-muted focus-visible:bg-card focus-visible:ring-ring w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-1"
              />
            </label>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void run()}
              disabled={pending}
              className="gap-1.5"
            >
              {pending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RefreshCw className="size-3.5" />
              )}
              Reprocess
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
