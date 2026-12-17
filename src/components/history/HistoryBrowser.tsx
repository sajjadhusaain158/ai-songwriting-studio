import Link from "next/link";
import { CopyButton } from "@/components/ui/CopyButton";
import { DataState, UnreadyState } from "@/components/feedback/UnreadyState";
import { buttonClassName } from "@/components/ui/Button";
import { formatTimestamp } from "@/lib/format";
import {
  HISTORY_PAGE_SIZE,
  generationTypeLabel,
  historyPageHref,
  inputRows,
  inputSummary,
  parseHistoryPage,
} from "@/lib/generations";
import { listGenerations } from "@/lib/data";
import { cn } from "@/lib/cn";
import type { GenerationRecord, GenerationType, HistoryData, LoadState } from "@/types/studio";

const SECTIONS = [
  {
    type: "lyrics" as const,
    title: "Lyrics",
    param: "lyricsPage",
    emptyTitle: "No lyrics yet",
    emptyMessage: "Saved lyrics appear here after a successful generation.",
    actionHref: "/lyrics",
    actionLabel: "Write lyrics",
  },
  {
    type: "music_prompt" as const,
    title: "Music prompts",
    param: "musicPage",
    emptyTitle: "No music prompts yet",
    emptyMessage: "Saved music prompts appear here after a successful generation.",
    actionHref: "/music",
    actionLabel: "Write a music prompt",
  },
];

function sharedBlocker(left: LoadState<HistoryData>, right: LoadState<HistoryData>) {
  if (left.status === "ok" || right.status === "ok" || left.status !== right.status) return null;
  if (left.status === "error" && right.status === "error" && left.message !== right.message) return null;
  return left;
}

export async function HistoryBrowser({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const [lyrics, music] = await Promise.all([
    listGenerations("lyrics", parseHistoryPage(params.lyricsPage), HISTORY_PAGE_SIZE),
    listGenerations("music_prompt", parseHistoryPage(params.musicPage), HISTORY_PAGE_SIZE),
  ]);
  const blocker = sharedBlocker(lyrics, music);

  if (blocker) return <UnreadyState state={blocker} />;

  return (
    <div className="space-y-8">
      <HistorySection config={SECTIONS[0]} state={lyrics} params={params} />
      <HistorySection config={SECTIONS[1]} state={music} params={params} />
    </div>
  );
}

function HistorySection({
  config,
  state,
  params,
}: {
  config: (typeof SECTIONS)[number];
  state: LoadState<HistoryData>;
  params: Record<string, string | string[] | undefined>;
}) {
  const headingId = `${config.type}-history`;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id={headingId} className="font-display text-2xl text-ink">
          {config.title}
        </h2>
        {state.status === "ok" ? (
          <p className="text-sm text-muted">
            {state.data.total} saved
          </p>
        ) : null}
      </div>

      {state.status !== "ok" ? <UnreadyState state={state} /> : null}

      {state.status === "ok" && state.data.total === 0 ? (
        <DataState title={config.emptyTitle} message={config.emptyMessage}>
          <Link href={config.actionHref} className={buttonClassName("primary")}>
            {config.actionLabel}
          </Link>
        </DataState>
      ) : null}

      {state.status === "ok" && state.data.total > 0 && state.data.entries.length === 0 ? (
        <DataState title="Nothing on this page" message="This page is past the end of your saved generations.">
          <Link href={historyPageHref(params, config.type, 1)} className={buttonClassName("secondary")}>
            Back to the first page
          </Link>
        </DataState>
      ) : null}

      {state.status === "ok" && state.data.entries.length > 0 ? (
        <>
          {state.data.skipped > 0 ? (
            <p className="text-sm text-warn" role="status">
              {state.data.skipped} {state.data.skipped === 1 ? "entry on this page was" : "entries on this page were"}{" "}
              skipped because the saved data did not match the current shape.
            </p>
          ) : null}
          <ul className="space-y-3">
            {state.data.entries.map((entry) => (
              <HistoryEntry key={entry.id} entry={entry} />
            ))}
          </ul>
          <HistoryPager type={config.type} data={state.data} params={params} label={config.title} />
        </>
      ) : null}
    </section>
  );
}

function HistoryEntry({ entry }: { entry: GenerationRecord }) {
  const rows = inputRows(entry.type, entry.input);
  const label = generationTypeLabel(entry.type);

  return (
    <li id={entry.id} className="rounded-2xl border border-line bg-canvas-2 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-violet-2">{label}</p>
        <time dateTime={entry.createdAt} className="text-sm text-muted">
          {formatTimestamp(entry.createdAt)}
        </time>
      </div>
      <p className="mt-2 font-medium break-words text-ink">{inputSummary(entry.type, entry.input)}</p>
      <p aria-hidden className="mt-2 line-clamp-2 text-sm leading-6 break-words whitespace-pre-wrap text-muted">
        {entry.output}
      </p>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-violet-2 underline-offset-4 hover:underline">
          View full {label.toLowerCase()}
        </summary>
        <div className="mt-4 space-y-4">
          {rows.length > 0 ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              {rows.map((row) => (
                <div key={row.label}>
                  <dt className="text-sm text-muted">{row.label}</dt>
                  <dd className="mt-1 text-sm leading-6 break-words whitespace-pre-wrap text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted">The saved input could not be read.</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-ink">Generated output</h3>
            <CopyButton text={entry.output} label={`Copy ${label.toLowerCase()}`} />
          </div>
          <p className="text-base leading-8 break-words whitespace-pre-wrap text-ink">{entry.output}</p>
        </div>
      </details>
    </li>
  );
}

function HistoryPager({
  type,
  data,
  params,
  label,
}: {
  type: GenerationType;
  data: HistoryData;
  params: Record<string, string | string[] | undefined>;
  label: string;
}) {
  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  if (data.total <= data.pageSize) return null;

  const previous = data.page > 1 ? historyPageHref(params, type, data.page - 1) : null;
  const next = data.page < pageCount ? historyPageHref(params, type, data.page + 1) : null;

  return (
    <nav aria-label={`${label} pages`} className="flex flex-wrap items-center justify-between gap-3">
      {previous ? (
        <Link href={previous} className={buttonClassName("secondary")}>
          Previous
        </Link>
      ) : (
        <span className={cn(buttonClassName("secondary"), "pointer-events-none opacity-50")} aria-disabled="true">
          Previous
        </span>
      )}
      <p className="text-sm text-muted">
        Page {data.page} of {pageCount}
      </p>
      {next ? (
        <Link href={next} className={buttonClassName("secondary")}>
          Next
        </Link>
      ) : (
        <span className={cn(buttonClassName("secondary"), "pointer-events-none opacity-50")} aria-disabled="true">
          Next
        </span>
      )}
    </nav>
  );
}
