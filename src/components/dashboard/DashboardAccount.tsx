import Link from "next/link";
import { UnreadyState } from "@/components/feedback/UnreadyState";
import { formatTimestamp } from "@/lib/format";
import { generationTypeLabel, inputSummary } from "@/lib/generations";
import { getDashboard } from "@/lib/data";

export async function DashboardAccount() {
  const state = await getDashboard();
  if (state.status !== "ok") return <UnreadyState state={state} />;

  return (
    <div className="mt-6 space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Credits"
          value={String(state.data.balance)}
          hint={
            state.data.balance === 0
              ? "This account has no credits yet."
              : "Available to spend on saved generations."
          }
        />
        <Stat label="Lyrics" value={String(state.data.lyricCount)} hint="Saved on your account." />
        <Stat label="Music prompts" value={String(state.data.musicCount)} hint="Saved on your account." />
      </div>
      <section className="rounded-2xl border border-line bg-canvas-2 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl text-ink">Recent generations</h2>
          <Link href="/history" className="text-sm font-medium text-violet-2 underline-offset-4 hover:underline">
            View history
          </Link>
        </div>
        {state.data.recent.length === 0 ? (
          <p className="mt-4 text-sm leading-6 text-muted">Nothing has been saved yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {state.data.recent.map((entry) => (
              <li key={entry.id} className="py-3">
                <p className="text-sm text-violet-2">{generationTypeLabel(entry.type)}</p>
                <p className="mt-1 line-clamp-2 font-medium text-ink">{inputSummary(entry.type, entry.input)}</p>
                <p className="mt-1 text-sm text-muted">{formatTimestamp(entry.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <section className="rounded-2xl border border-line bg-canvas-2 px-4 py-4">
      <h2 className="text-sm font-medium text-muted">{label}</h2>
      <p className="mt-2 font-display text-3xl text-ink">{value}</p>
      <p className="mt-2 text-sm leading-6 text-muted">{hint}</p>
    </section>
  );
}
