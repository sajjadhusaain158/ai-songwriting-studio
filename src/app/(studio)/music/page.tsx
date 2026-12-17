import type { Metadata } from "next";
import { MusicPromptGenerator } from "@/components/generators/MusicPromptGenerator";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Music Prompt Generator",
  description: "Generate a music prompt from an idea, genre, mood, instruments, vocal style, and tempo.",
};

export default function MusicPage() {
  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="Music Prompt Generator"
        description="Describe the record you want. Groq writes a prompt you can hand to a music model. This page does not render audio."
      />
      <MusicPromptGenerator />
    </>
  );
}
