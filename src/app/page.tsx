import Link from "next/link";
import { Clock3, Music2, PenLine } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { buttonClassName } from "@/components/ui/Button";

const features = [
  {
    href: "/lyrics",
    title: "Lyric Generator",
    body: "Topic, genre, mood, and language go to Groq. The response is original text, not a canned verse.",
    icon: PenLine,
  },
  {
    href: "/music",
    title: "Music Prompt Generator",
    body: "Turn an idea, instrumentation, vocal style, and tempo into a prompt. Audio is not generated here.",
    icon: Music2,
  },
  {
    href: "/history",
    title: "History",
    body: "Saved drafts live in your Supabase account. The history page stays empty until a real save exists.",
    icon: Clock3,
  },
] as const;

export default function HomePage() {
  return (
    <div>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 md:px-8">
        <Logo href="/" />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link href="/login" className={buttonClassName("ghost")}>
            Sign in
          </Link>
          <Link href="/dashboard" className={buttonClassName("primary")}>
            Open studio
          </Link>
        </nav>
      </header>
      <main id="main-content">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-14 md:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
          <div>
            <p className="text-sm font-medium tracking-[0.16em] text-violet-2 uppercase">Songwriting studio</p>
            <h1 className="mt-4 max-w-xl font-display text-5xl leading-[1.05] font-semibold tracking-tight text-ink md:text-6xl">
              Write the song. Keep every draft.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-muted">
              MelodyAI turns a topic, a mood, and a tempo into lyrics and music prompts. Credits and history stay in
              Supabase. Generation runs through Groq on the server.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/dashboard" className={buttonClassName("primary")}>
                Open the studio
              </Link>
              <Link href="/signup" className={buttonClassName("secondary")}>
                Create an account
              </Link>
            </div>
          </div>
          <div className="rounded-3xl border border-line bg-canvas-2 p-5 shadow-[0_30px_80px_-48px_rgba(0,0,0,0.8)]">
            <p className="text-sm font-medium text-violet-2">Studio preview</p>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-line bg-canvas px-3 py-3 text-sm text-muted">Topic</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-line bg-canvas px-3 py-3 text-sm text-muted">Genre</div>
                <div className="rounded-xl border border-line bg-canvas px-3 py-3 text-sm text-muted">Mood</div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-dashed border-line px-4 py-8">
              <p className="font-medium text-ink">Waiting for a real response</p>
              <p className="mt-2 text-sm leading-6 text-muted">
                Generated lyrics appear here only after Groq returns them.
              </p>
            </div>
          </div>
        </section>
        <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-20 md:grid-cols-3 md:px-8">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link
                key={feature.href}
                href={feature.href}
                className="rounded-2xl border border-line bg-canvas-2 p-5 transition hover:border-violet-2/70"
              >
                <Icon aria-hidden className="size-5 text-violet-2" />
                <h2 className="mt-4 font-display text-xl text-ink">{feature.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{feature.body}</p>
              </Link>
            );
          })}
        </section>
      </main>
    </div>
  );
}
