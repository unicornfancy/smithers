"use client";

import { Loader2, Sparkles, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import type { ContextItem } from "@smithers/mcp-client";

import {
  resolveCallTranscriptContextAction,
  resolveContextUrlAction,
} from "@/app/drafts/actions";
import {
  getDraftContextSuggestionsAction,
  getProjectHiveMindSlugsAction,
  listPinnedContextAction,
  pinContextAction,
  type DraftContextSuggestion,
} from "@/app/projects/[slug]/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PinnedRow {
  type: ContextItem["type"];
  ref: string;
  label: string;
  added: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title shown at the top of the dialog (e.g. "Draft reply for #12345"). */
  title: string;
  /** Project the context is being pinned/picked against. */
  projectSlug: string;
  /**
   * Optional read-only context block shown at the top of the picker —
   * e.g. the latest partner message on the Zendesk ticket the user is
   * about to reply to. Surfaces information they need to choose extra
   * context without forcing them to leave the dialog.
   */
  preview?: { label: string; body: string; meta?: string } | null;
  /**
   * When the picker is opened from a Zendesk ticket reply flow, pass
   * the ticket id so the suggestion engine doesn't propose the same
   * ticket the user is already replying to.
   */
  excludeZendeskTicketId?: string;
  /**
   * Called when the user confirms — receives the curated list of context
   * items (with bodies) that should be passed to the agent. Empty list
   * is a valid choice (means "no extra context"). The second arg is the
   * (optional) free-form intent string the user typed: what this draft
   * should be about / what tone to take ("delivering the dev site for
   * review, not a thank-you reply"). Empty string when not supplied —
   * the agent falls through to inferring from context.
   */
  onGenerate: (items: ContextItem[], intent: string) => void;
  /** Disable the Generate button externally (e.g. while the agent runs). */
  busy?: boolean;
}

/**
 * Phase H draft context picker. Shown BEFORE the agent runs so the user
 * can review pinned items + attach extras + skip the suggestion engine
 * (H5, not yet built). Generate button is disabled until the user has
 * either attached/opted-in to ≥1 item or explicitly chosen "no extra
 * context" via the No Context checkbox — prevents silent agent runs
 * with stale defaults.
 */
export function DraftContextPickerDialog({
  open,
  onOpenChange,
  title,
  projectSlug,
  preview,
  excludeZendeskTicketId,
  onGenerate,
  busy,
}: Props) {
  const [pinned, setPinned] = React.useState<PinnedRow[]>([]);
  const [pinnedLoading, setPinnedLoading] = React.useState(false);
  // refs keyed by `pinned-<ref>` or `attached-<ref>` so we can dedupe.
  const [pinnedSelected, setPinnedSelected] = React.useState<Set<string>>(
    new Set(),
  );
  const [attached, setAttached] = React.useState<ContextItem[]>([]);
  const [urlInput, setUrlInput] = React.useState("");
  const [resolving, setResolving] = React.useState(false);
  const [pinThis, setPinThis] = React.useState(false);
  const [acknowledgedNoContext, setAcknowledgedNoContext] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<DraftContextSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = React.useState(false);
  const [suggestedSelected, setSuggestedSelected] = React.useState<Set<string>>(
    new Set(),
  );
  // Optional steering string: "this email is delivering the dev site
  // for review" / "soft reminder, don't push" / etc. Renders into the
  // agent prompt so it can pick the right tone + opener for what the
  // user is actually trying to do, not just what the last message was.
  const [intent, setIntent] = React.useState("");

  const reviewed =
    pinnedSelected.size > 0 ||
    attached.length > 0 ||
    suggestedSelected.size > 0 ||
    acknowledgedNoContext;

  // Reset + load pinned items each time the dialog opens.
  React.useEffect(() => {
    if (!open) return;
    setUrlInput("");
    setPinThis(false);
    setAcknowledgedNoContext(false);
    setAttached([]);
    setSuggestedSelected(new Set());
    setIntent("");
    setPinnedLoading(true);
    setSuggestionsLoading(true);
    void listPinnedContextAction(projectSlug)
      .then((res) => {
        setPinned(res.rows);
        // Default: pre-select all pins; user can opt-out.
        setPinnedSelected(new Set(res.rows.map((r) => r.ref)));
      })
      .catch(() => {
        setPinned([]);
        setPinnedSelected(new Set());
      })
      .finally(() => setPinnedLoading(false));
    void getDraftContextSuggestionsAction(projectSlug, {
      excludeZendeskTicketId,
    })
      .then((res) => setSuggestions(res.rows))
      .catch(() => setSuggestions([]))
      .finally(() => setSuggestionsLoading(false));
  }, [open, projectSlug, excludeZendeskTicketId]);

  function togglePinned(ref: string) {
    setPinnedSelected((prev) => {
      const next = new Set(prev);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  }

  function toggleSuggested(ref: string) {
    setSuggestedSelected((prev) => {
      const next = new Set(prev);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  }

  function removeAttached(ref: string) {
    setAttached((prev) => prev.filter((item) => item.ref !== ref));
  }

  async function attachUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed || resolving) return;
    if (attached.some((it) => it.ref === trimmed)) {
      toast.error("Already attached");
      return;
    }
    if (pinned.some((p) => p.ref === trimmed)) {
      toast.error("Already pinned to this project");
      return;
    }
    setResolving(true);
    try {
      const res = await resolveContextUrlAction(trimmed);
      if (!res.ok) {
        toast.error(res.reason);
        return;
      }
      setAttached((prev) => [...prev, res.item]);
      // Optional: also pin permanently.
      if (pinThis) {
        const pinResult = await pinContextAction(projectSlug, {
          type: res.item.type,
          ref: res.item.ref,
          label: res.item.label,
        });
        if (pinResult.ok) {
          toast.success("Attached + pinned to project");
          setPinned((prev) => [
            ...prev,
            {
              type: res.item.type,
              ref: res.item.ref,
              label: res.item.label,
              added: new Date().toISOString().slice(0, 10),
            },
          ]);
          setPinnedSelected((prev) => new Set(prev).add(res.item.ref));
          // Drop from attached since it's now in the pinned list.
          setAttached((prev) => prev.filter((it) => it.ref !== res.item.ref));
        } else {
          toast.error(`Attached, but pinning failed: ${pinResult.reason}`);
        }
      } else {
        toast.success("Attached");
      }
      setUrlInput("");
      setPinThis(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Resolve failed");
    } finally {
      setResolving(false);
    }
  }

  async function generate() {
    // Build the curated context list — manual attachments + selected pins
    // + selected suggestions. For pinned items + suggestions, we have
    // type/ref/label but NO body (intentionally not persisted). Re-resolve
    // them now so the agent sees fresh content.
    const curated: ContextItem[] = [...attached];

    // Resolve a Hive-Mind slug pair once so call-transcript suggestions
    // and pins can be looked up. Lazy — only fetched when needed.
    let hmSlugsPromise: Promise<{ partnerSlug: string; projectSlug: string } | null> | null = null;
    function getHmSlugs() {
      if (!hmSlugsPromise) hmSlugsPromise = getProjectHiveMindSlugsAction(projectSlug);
      return hmSlugsPromise;
    }

    async function resolvePinOrSuggestion(item: {
      type: ContextItem["type"];
      ref: string;
      label: string;
    }): Promise<ContextItem> {
      if (item.type === "call-transcript") {
        const slugs = await getHmSlugs();
        if (slugs) {
          const res = await resolveCallTranscriptContextAction({
            partnerSlug: slugs.partnerSlug,
            projectSlug: slugs.projectSlug,
            ref: item.ref,
          }).catch(() => null);
          if (res?.ok) return res.item;
        }
        // Couldn't resolve — fall back to label-only so the agent at
        // least knows there was a call to consider.
        return { type: item.type, ref: item.ref, label: item.label, body: item.label };
      }
      const isUrl = /^https?:\/\//i.test(item.ref);
      if (!isUrl) {
        return { type: item.type, ref: item.ref, label: item.label, body: item.label };
      }
      const res = await resolveContextUrlAction(item.ref).catch(() => null);
      if (res?.ok) return res.item;
      return { type: item.type, ref: item.ref, label: item.label, body: item.label };
    }

    const selectedPins = pinned.filter((p) => pinnedSelected.has(p.ref));
    for (const pin of selectedPins) {
      curated.push(
        await resolvePinOrSuggestion({ type: pin.type, ref: pin.ref, label: pin.label }),
      );
    }

    const selectedSuggestions = suggestions.filter((s) =>
      suggestedSelected.has(s.ref),
    );
    for (const sug of selectedSuggestions) {
      curated.push(
        await resolvePinOrSuggestion({ type: sug.type, ref: sug.ref, label: sug.label }),
      );
    }

    onGenerate(curated, intent.trim());
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] max-w-2xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <p className="text-muted-foreground text-sm">
            Pick the extra context to include with this draft. Smithers
            won&apos;t generate anything until you&apos;ve reviewed.
          </p>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {preview ? (
            <section className="space-y-1.5">
              <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                {preview.label}
                {preview.meta ? (
                  <span className="text-muted-foreground/70 ml-2 normal-case">
                    {preview.meta}
                  </span>
                ) : null}
              </h3>
              <div className="bg-muted/40 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border px-3 py-2 text-xs leading-relaxed">
                {preview.body}
              </div>
            </section>
          ) : null}

          <section className="space-y-1.5">
            <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              What should this draft be about?
              <span className="text-muted-foreground/70 ml-2 normal-case">
                optional
              </span>
            </h3>
            <textarea
              value={intent}
              onChange={(e) => setIntent(e.target.value)}
              placeholder="e.g. delivering the dev site for review · soft reminder about the open question from last week · scheduling a kickoff call"
              rows={2}
              className="border-transparent bg-muted focus-visible:bg-card focus-visible:ring-ring w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-2"
              disabled={busy}
            />
            <p className="text-muted-foreground/70 text-xs">
              Smithers infers tone + intent from the thread otherwise. Use
              this when the next message is a different kind from the last
              (e.g. last message was a thank-you, but you&apos;re actually
              delivering work for review).
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Suggestions
            </h3>
            {suggestionsLoading ? (
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <Loader2 className="size-3 animate-spin" />
                Loading suggestions…
              </div>
            ) : suggestions.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                No recent activity to suggest.
              </p>
            ) : (
              <ul className="divide-border divide-y overflow-hidden rounded-md border">
                {suggestions.map((row) => (
                  <li
                    key={row.ref}
                    className="flex items-start gap-2 px-3 py-2"
                  >
                    <input
                      type="checkbox"
                      checked={suggestedSelected.has(row.ref)}
                      onChange={() => toggleSuggested(row.ref)}
                      className="mt-1 size-4 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="shrink-0 font-normal text-xs"
                        >
                          {row.type}
                        </Badge>
                        <div className="min-w-0 flex-1 truncate">
                          {row.label}
                        </div>
                      </div>
                      <div className="text-muted-foreground mt-0.5 flex max-w-full items-center gap-1.5 text-xs">
                        <span className="truncate">{row.sourceLabel}</span>
                        {row.timestamp ? (
                          <>
                            <span aria-hidden>·</span>
                            <span className="shrink-0">
                              {formatRelative(row.timestamp)}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Pinned to this project
            </h3>
            {pinnedLoading ? (
              <div className="text-muted-foreground flex items-center gap-2 text-xs">
                <Loader2 className="size-3 animate-spin" />
                Loading pins…
              </div>
            ) : pinned.length === 0 ? (
              <p className="text-muted-foreground text-xs">
                No pinned context yet. Pin items via the Attach field below
                with the &quot;Pin permanently&quot; checkbox.
              </p>
            ) : (
              <ul className="divide-border divide-y overflow-hidden rounded-md border">
                {pinned.map((row) => (
                  <li
                    key={row.ref}
                    className="flex items-start gap-2 px-3 py-2"
                  >
                    <input
                      type="checkbox"
                      checked={pinnedSelected.has(row.ref)}
                      onChange={() => togglePinned(row.ref)}
                      className="mt-1 size-4 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="shrink-0 font-normal text-xs"
                        >
                          {row.type}
                        </Badge>
                        <div className="min-w-0 flex-1 truncate">
                          {row.label}
                        </div>
                      </div>
                      <a
                        href={row.ref}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground mt-0.5 block max-w-full truncate text-xs hover:underline"
                      >
                        {row.ref}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              Attach for this draft
            </h3>
            <div className="flex gap-2">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void attachUrl();
                }}
                placeholder="Paste Slack / GitHub / Linear / Zendesk URL"
                className="border-transparent bg-muted focus-visible:bg-card focus-visible:ring-ring flex-1 rounded-lg border px-2.5 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2"
                disabled={resolving}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void attachUrl()}
                disabled={!urlInput.trim() || resolving}
              >
                {resolving ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  "Attach"
                )}
              </Button>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pinThis}
                onChange={(e) => setPinThis(e.target.checked)}
                className="size-3.5"
              />
              Pin permanently to this project (so future drafts see it too)
            </label>
            {attached.length > 0 ? (
              <ul className="divide-border divide-y overflow-hidden rounded-md border">
                {attached.map((item) => (
                  <li key={item.ref} className="flex items-start gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="shrink-0 font-normal text-xs"
                        >
                          {item.type}
                        </Badge>
                        <div className="min-w-0 flex-1 truncate">
                          {item.label}
                        </div>
                      </div>
                      <div className="text-muted-foreground mt-0.5 max-w-full truncate text-xs">
                        {item.ref}
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removeAttached(item.ref)}
                      className="size-6 shrink-0"
                      title="Remove"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          {!reviewed ? (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={acknowledgedNoContext}
                onChange={(e) =>
                  setAcknowledgedNoContext(e.target.checked)
                }
                className="size-3.5"
              />
              No extra context — generate without pins or attachments
            </label>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            onClick={() => void generate()}
            disabled={!reviewed || busy}
          >
            {busy ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <Sparkles className="mr-1.5 size-3.5" />
            )}
            Generate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function formatRelative(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffMs = Date.now() - ts;
  const seconds = Math.round(diffMs / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.round(days / 7);
  return `${weeks}w ago`;
}
