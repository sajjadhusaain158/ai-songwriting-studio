"use client";

import { useEffect } from "react";
import { buttonClassName } from "@/components/ui/Button";

export function ErrorFallback({
  error,
  retry,
  contained = false,
}: {
  error: unknown;
  retry: () => void;
  contained?: boolean;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const content = (
    <div className="max-w-lg">
      <h1 className="font-display text-3xl text-ink">Something went wrong</h1>
      <p className="mt-3 text-base leading-7 text-muted">
        This page hit an unexpected error. If a generation just finished, check History before starting another one.
      </p>
      <button type="button" onClick={() => retry()} className={buttonClassName("primary", "mt-6")}>
        Try again
      </button>
    </div>
  );

  if (contained) return content;

  return (
    <main id="main-content" className="mx-auto flex min-h-[70vh] w-full max-w-6xl flex-col justify-center px-4">
      {content}
    </main>
  );
}
