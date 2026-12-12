"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Copies the line that starts a project thread, to paste into a new agent thread. */
export function CopyThreadOpener({ projectName }: { projectName: string }) {
  const [copied, setCopied] = React.useState(false);
  const opener = `Let's work on ${projectName}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(opener);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button type="button" size="sm" onClick={copy} title={opener}>
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : "Copy thread opener"}</span>
    </Button>
  );
}
