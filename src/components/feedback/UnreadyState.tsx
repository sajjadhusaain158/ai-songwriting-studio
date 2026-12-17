import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { buttonClassName } from "@/components/ui/Button";
import type { LoadState } from "@/types/studio";

export function DataState({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-dashed border-line bg-canvas-2/80 px-5 py-8">
      <h2 className="font-display text-xl text-ink">{title}</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{message}</p>
      {children ? <div className="mt-5 flex flex-wrap gap-3">{children}</div> : null}
    </section>
  );
}

export function UnreadyState({ state }: { state: Exclude<LoadState<unknown>, { status: "ok" }> }) {
  if (state.status === "unauthenticated") {
    return (
      <DataState
        title="Sign in required"
        message="Credits and history are read from your Supabase account. This screen does not invent a balance."
      >
        <Link href="/login" className={buttonClassName("primary")}>
          Sign in
        </Link>
        <Link href="/signup" className={buttonClassName("secondary")}>
          Create an account
        </Link>
      </DataState>
    );
  }

  if (state.status === "unconfigured") {
    return (
      <DataState title="Supabase is not connected" message={state.message}>
        <Link href="/settings" className={buttonClassName("secondary")}>
          Open settings
        </Link>
      </DataState>
    );
  }

  return <Alert tone="error">{state.message}</Alert>;
}
