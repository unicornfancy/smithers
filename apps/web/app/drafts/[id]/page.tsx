import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileEdit } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { DraftEditor } from "@/components/draft-editor";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { decodeDraftIdFromUrl } from "@/lib/draft-id-url";
import { getVault } from "@/lib/server/vault";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: encoded } = await params;
  const id = decodeDraftIdFromUrl(encoded);
  const vault = await getVault();
  const draft = vault.status().exists
    ? await vault.readDraft(id).catch(() => null)
    : null;
  return {
    title: draft ? `${draft.title} · Drafts` : "Draft · Smithers",
  };
}

export default async function DraftEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: encoded } = await params;
  const id = decodeDraftIdFromUrl(encoded);
  const vault = await getVault();
  if (!vault.status().exists) notFound();

  const draft = await vault.readDraft(id);
  if (!draft) notFound();

  return (
    <>
      <AppHeader
        title={draft.title}
        subtitle={
          <span className="inline-flex items-center gap-2">
            <FileEdit className="size-3.5" />
            {draft.relative_path}
            {draft.project_slug ? (
              <>
                <span className="text-muted-foreground/60">·</span>
                <Link
                  href={`/projects/${draft.project_slug}`}
                  className="hover:text-foreground underline-offset-2 hover:underline"
                >
                  {draft.project_slug}
                </Link>
              </>
            ) : null}
            <span className="text-muted-foreground/60">·</span>
            <span>{draft.state === "archived" ? "archived" : "in progress"}</span>
            {draft.channel || draft.thread ? (
              <>
                <span className="text-muted-foreground/60">·</span>
                {draft.thread && /^https?:\/\//.test(draft.thread) ? (
                  <a
                    href={draft.thread}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-foreground underline-offset-2 hover:underline"
                  >
                    {draft.channel ? `${draft.channel} thread` : "thread"}
                  </a>
                ) : (
                  <span>{[draft.channel, draft.thread].filter(Boolean).join(" ")}</span>
                )}
              </>
            ) : null}
          </span>
        }
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/drafts" className="gap-1.5">
              <ArrowLeft className="size-3.5" />
              All drafts
            </Link>
          </Button>
        }
      />
      <PageShell className="max-w-4xl">
        {draft.context_preview ? (
          <section className="space-y-1.5">
            <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              {draft.context_preview_label ?? "Context"}
              {draft.context_preview_meta ? (
                <span className="text-muted-foreground/70 ml-2 normal-case">
                  {draft.context_preview_meta}
                </span>
              ) : null}
            </div>
            <div className="bg-muted/40 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border px-3 py-2 text-xs leading-relaxed">
              {draft.context_preview}
            </div>
          </section>
        ) : null}
        <DraftEditor
          draftId={draft.draft_id}
          initialBody={draft.body}
          archived={draft.state === "archived"}
        />
      </PageShell>
    </>
  );
}
