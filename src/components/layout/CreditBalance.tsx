import Link from "next/link";
import { Coins } from "lucide-react";
import { formatCreditCount, generationCost } from "@/lib/credits";
import { getCreditBalance } from "@/lib/data";

export async function CreditBalance({ compact = false }: { compact?: boolean }) {
  const state = await getCreditBalance();

  if (compact) {
    if (state.status === "ok") {
      return (
        <Link
          href="/settings"
          className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-sm font-medium text-ink"
          aria-label={`${formatCreditCount(state.data.balance)} available`}
        >
          {formatCreditCount(state.data.balance)}
        </Link>
      );
    }

    if (state.status === "unauthenticated") {
      return (
        <Link href="/login" className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-sm text-ink">
          Sign in
        </Link>
      );
    }

    return <span className="text-sm text-muted">Credits unavailable</span>;
  }

  return (
    <div className="rounded-2xl border border-line bg-canvas px-4 py-3">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Coins aria-hidden className="size-4 text-violet-2" />
        Credits
      </div>
      {state.status === "ok" ? (
        <>
          <p className="mt-1 font-display text-3xl text-ink">{state.data.balance}</p>
          <p className="mt-1 text-sm leading-6 text-muted">
            Lyrics cost {generationCost("lyrics")} credits. Music prompts cost {generationCost("music_prompt")}. Failed generations are refunded.
          </p>
        </>
      ) : null}
      {state.status === "unauthenticated" ? (
        <p className="mt-2 text-sm leading-6 text-muted">
          <Link href="/login" className="font-medium text-violet-2 underline-offset-4 hover:underline">
            Sign in
          </Link>{" "}
          to view your balance.
        </p>
      ) : null}
      {state.status === "unconfigured" ? (
        <p className="mt-2 text-sm leading-6 text-muted">Unavailable until Supabase is configured.</p>
      ) : null}
      {state.status === "error" ? (
        <p className="mt-2 text-sm leading-6 text-danger" role="alert">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
