import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { buttonClassName } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4">
      <Logo href="/" />
      <h1 className="mt-8 font-display text-4xl font-semibold tracking-tight text-ink">Page not found</h1>
      <p className="mt-3 text-base leading-7 text-muted">That route is not part of MelodyAI.</p>
      <Link href="/dashboard" className={buttonClassName("primary", "mt-6 w-fit")}>
        Back to the studio
      </Link>
    </main>
  );
}
