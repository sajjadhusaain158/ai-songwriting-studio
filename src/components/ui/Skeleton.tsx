export function PanelSkeleton({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-canvas-2 p-6" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden className="space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-white/10" />
        <div className="h-8 w-24 animate-pulse rounded bg-white/10" />
        <div className="h-4 w-full animate-pulse rounded bg-white/10" />
      </div>
    </div>
  );
}

export function NavSkeleton() {
  return (
    <ul className="space-y-1" aria-hidden>
      {["dashboard", "lyrics", "music", "history", "settings"].map((item) => (
        <li key={item} className="h-11 animate-pulse rounded-xl bg-white/5" />
      ))}
    </ul>
  );
}

export function CreditSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <span className="inline-flex items-center">
        <span className="sr-only">Loading credits</span>
        <span aria-hidden className="inline-block h-8 w-24 animate-pulse rounded-full bg-white/10" />
      </span>
    );
  }

  return (
    <div className="h-28 animate-pulse rounded-2xl bg-white/5" aria-busy="true">
      <span className="sr-only">Loading credit balance</span>
    </div>
  );
}

export function AccountSkeleton() {
  return (
    <div className="h-24 animate-pulse rounded-2xl bg-white/5" aria-busy="true">
      <span className="sr-only">Loading account</span>
    </div>
  );
}
