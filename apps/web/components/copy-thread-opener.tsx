"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

/** A button that copies a line of text to paste into an agent thread. */
export function CopyTextButton({
  text,
  label,
  variant = "default",
}: {
  text: string;
  label: string;
  variant?: "default" | "ghost" | "secondary";
}) {
  const [copied, setCopied] = React.useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button type="button" size="sm" variant={variant} onClick={copy} title={text}>
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}

/** Copies the line that starts a project thread, to paste into a new agent thread. */
export function CopyThreadOpener({ projectName }: { projectName: string }) {
  return <CopyTextButton text={`Let's work on ${projectName}`} label="Copy thread opener" />;
}
