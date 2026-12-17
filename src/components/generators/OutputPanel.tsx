"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";

function recovery(code?: string) {
  if (code === "UNAUTHENTICATED") return { href: "/login", label: "Sign in" };
  if (code === "UNCONFIGURED" || code === "INSUFFICIENT_CREDITS" || code === "PERSISTENCE") {
    return { href: "/settings", label: "Review settings" };
  }
  return null;
}

export function OutputPanel({
  title,
  emptyTitle,
  emptyBody,
  loadingLabel,
  loading,
  output,
  warning,
  error,
}: {
  title: string;
  emptyTitle: string;
  emptyBody: string;
  loadingLabel: string;
  loading: boolean;
  output: string | null;
  warning: string | null;
  error: { message: string; code?: string } | null;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (loading || !output) return;
    headingRef.current?.focus();
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [loading, output]);

  const nextStep = recovery(error?.code);
  const liveText = loading ? loadingLabel : error ? error.message : output ? `${title} ready.` : "";

  return (
    <Card className="min-h-80">
      <div className="flex items-start justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl text-ink outline-none">
          {title}
        </h2>
        {output ? <CopyButton text={output} label={`Copy ${title.toLowerCase()}`} /> : null}
      </div>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveText}
      </div>
      <div ref={panelRef} aria-busy={loading || undefined} className="mt-4 space-y-4">
        {loading ? <Alert tone="info">{loadingLabel}</Alert> : null}
        {error ? (
          <Alert tone="error">
            <p>{error.message}</p>
            {nextStep ? (
              <p className="mt-2">
                <Link href={nextStep.href} className="font-semibold underline underline-offset-4">
                  {nextStep.label}
                </Link>
              </p>
            ) : null}
          </Alert>
        ) : null}
        {warning ? <Alert tone="warning">{warning}</Alert> : null}
        {output ? (
          <p className="text-base leading-8 whitespace-pre-wrap break-words text-ink">{output}</p>
        ) : null}
        {!output && !loading && !error ? (
          <div className="rounded-xl border border-dashed border-line px-4 py-8">
            <svg aria-hidden viewBox="0 0 120 36" className="mb-4 h-8 text-violet-2">
              <path
                d="M4 22V14M16 28V8M28 24V12M40 32V4M52 24V12M64 28V8M76 22V14M88 26V10M100 22V14M112 18V18"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
            <p className="font-medium text-ink">{emptyTitle}</p>
            <p className="mt-2 text-sm leading-6 text-muted">{emptyBody}</p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
