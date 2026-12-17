"use client";

import { useEffect, useState } from "react";
import { buttonClassName } from "@/components/ui/Button";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timeout = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [state]);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  const caption = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label;

  return (
    <button type="button" onClick={onCopy} className={buttonClassName("secondary")}>
      <span aria-live="polite">{caption}</span>
    </button>
  );
}
