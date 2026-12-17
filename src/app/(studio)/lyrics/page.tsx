import type { Metadata } from "next";
import { LyricGenerator } from "@/components/generators/LyricGenerator";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Lyric Generator",
  description: "Generate original lyrics from a topic, genre, mood, and language.",
};

export default function LyricsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="Lyric Generator"
        description="Send a topic, genre, mood, and language. The result comes back as Verse 1, Chorus, Verse 2, and Bridge."
      />
      <LyricGenerator />
    </>
  );
}
