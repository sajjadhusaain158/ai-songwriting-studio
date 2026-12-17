import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Music2, PenLine } from "lucide-react";
import { DashboardAccount } from "@/components/dashboard/DashboardAccount";
import { PageHeader } from "@/components/layout/PageHeader";
import { PanelSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your MelodyAI songwriting studio.",
};

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        eyebrow="Studio"
        title="Dashboard"
        description="Start a lyric or a music prompt. Your balance and saved drafts load from your account."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/lyrics" className="rounded-2xl border border-line bg-canvas-2 p-5 transition hover:border-violet-2/70">
          <PenLine aria-hidden className="size-5 text-violet-2" />
          <h2 className="mt-4 font-display text-2xl text-ink">Lyric Generator</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Topic, genre, mood, and language.</p>
        </Link>
        <Link href="/music" className="rounded-2xl border border-line bg-canvas-2 p-5 transition hover:border-violet-2/70">
          <Music2 aria-hidden className="size-5 text-violet-2" />
          <h2 className="mt-4 font-display text-2xl text-ink">Music Prompt Generator</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Idea, instruments, vocal style, and tempo.</p>
        </Link>
      </div>
      <div className="mt-4">
        <Suspense fallback={<PanelSkeleton label="Loading your account" />}>
          <DashboardAccount />
        </Suspense>
      </div>
    </>
  );
}
