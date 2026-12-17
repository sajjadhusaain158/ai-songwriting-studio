"use client";

import { ErrorFallback } from "@/components/feedback/ErrorFallback";

export default function StudioError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorFallback error={error} retry={retry} contained />;
}
