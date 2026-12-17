import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryBrowser } from "@/components/history/HistoryBrowser";
import { PageHeader } from "@/components/layout/PageHeader";
import { PanelSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "History",
  description: "Saved MelodyAI lyrics and music prompts.",
};

export default function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="History"
        description="Lyrics and music prompts are listed separately. Each list is read from your Supabase account."
      />
      <Suspense
        fallback={
          <div className="space-y-6">
            <PanelSkeleton label="Loading lyrics" />
            <PanelSkeleton label="Loading music prompts" />
          </div>
        }
      >
        <HistoryBrowser searchParams={searchParams} />
      </Suspense>
    </>
  );
}
