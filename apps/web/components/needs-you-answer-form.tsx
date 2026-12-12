"use client";

import * as React from "react";

import { answerNeedsYouProposal, chooseNeedsYouOption } from "@/app/projects/needs-you-actions";
import { Button } from "@/components/ui/button";

/**
 * Katie's answer to one proposal. The note box stays hidden until she
 * chooses to make changes, so the default view is two plain choices.
 */
export function NeedsYouAnswerForm({
  slug,
  id,
  canApprove,
  after,
  options,
}: {
  slug: string;
  id: string;
  /** True for proposals the agent can carry out itself once approved. */
  canApprove: boolean;
  /** Where to go once answered. The Today page passes the next item; elsewhere the page just refreshes. */
  after?: string;
  /** Ready-made answers. Each becomes a button that records that choice. */
  options?: string[];
}) {
  const [editing, setEditing] = React.useState(false);
  const noteRef = React.useRef<HTMLTextAreaElement>(null);
  const noteId = `note-${slug}-${id}`;

  React.useEffect(() => {
    if (editing) noteRef.current?.focus();
  }, [editing]);

  return (
    <form className="mt-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      {after ? <input type="hidden" name="after" value={after} /> : null}

      {editing ? (
        <>
          <label className="text-[13px] font-medium" htmlFor={noteId}>
            What should change
          </label>
          <textarea
            ref={noteRef}
            id={noteId}
            name="note"
            rows={4}
            required
            placeholder="Use Jan 20 instead of Jan 29, and drop the last sentence"
            className="bg-card focus-visible:ring-ring mt-1.5 block w-full resize-y rounded-lg px-3 py-2 text-sm leading-5 focus-visible:outline-none focus-visible:ring-2"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canApprove ? (
              <Button
                type="submit"
                formAction={answerNeedsYouProposal.bind(null, "approved")}
                size="sm"
                variant="secondary"
              >
                Approve with these changes
              </Button>
            ) : null}
            <Button
              type="submit"
              formAction={answerNeedsYouProposal.bind(null, "changes")}
              size="sm"
              variant={canApprove ? "ghost" : "secondary"}
            >
              Send back for a new draft
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {options?.map((option) => (
            <Button
              key={option}
              type="submit"
              formAction={chooseNeedsYouOption.bind(null, option)}
              size="sm"
              variant="secondary"
            >
              {option}
            </Button>
          ))}
          {canApprove && !options?.length ? (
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
            type="button"
            size="sm"
            variant={canApprove || options?.length ? "ghost" : "secondary"}
            onClick={() => setEditing(true)}
          >
            {options?.length ? "Something else" : "Make changes"}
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
      )}
    </form>
  );
}
