import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";

export function AuthScreen({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-12">
      <Logo href="/" />
      <h1 className="mt-8 font-display text-3xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-2 text-base leading-7 text-muted">{description}</p>
      <div className="mt-8">{children}</div>
      <div className="mt-6 text-sm leading-6 text-muted">{footer}</div>
    </main>
  );
}
