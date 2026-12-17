import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={cn("size-8 text-violet-2", className)}>
      <rect width="32" height="32" rx="10" fill="currentColor" fillOpacity="0.16" />
      <path
        d="M8 18v-4M12 21V11M16 24V8M20 21V11M24 18v-4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-lg", className)}>
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight text-ink">MelodyAI</span>
    </Link>
  );
}
