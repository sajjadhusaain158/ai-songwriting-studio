"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { NavSkeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

export function AppShell({
  children,
  credit,
  compactCredit,
  account,
}: {
  children: ReactNode;
  credit: ReactNode;
  compactCredit: ReactNode;
  account: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia("(max-width: 767px)");
    if (!media.matches) return;

    const aside = asideRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = () =>
      aside ? Array.from(aside.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    const initial = getFocusable();
    (initial[0] ?? aside)?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key !== "Tab" || !aside) return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = originalOverflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  return (
    <div className="md:grid md:grid-cols-[16.5rem_minmax(0,1fr)]">
      {open ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}

      <aside
        id="studio-sidebar"
        ref={asideRef}
        tabIndex={-1}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? "Studio navigation" : undefined}
        className={cn(
          "z-40 w-72 flex-col border-r border-line bg-canvas-2 md:sticky md:top-0 md:flex md:h-dvh",
          open ? "fixed inset-y-0 left-0 flex" : "hidden md:flex",
        )}
      >
        <div className="flex items-center justify-between px-4 py-5">
          <Logo href="/dashboard" />
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-xl border border-line md:hidden"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <nav aria-label="Studio" className="px-3">
          <Suspense fallback={<NavSkeleton />}>
            <SidebarNav onNavigate={() => setOpen(false)} />
          </Suspense>
        </nav>
        <div className="mt-auto space-y-3 p-3">
          {credit}
          {account}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur md:hidden">
          <Logo href="/dashboard" />
          <div className="ml-auto">{compactCredit}</div>
          <button
            ref={menuRef}
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-xl border border-line"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="studio-sidebar"
            onClick={() => setOpen(true)}
          >
            <Menu aria-hidden className="size-5" />
          </button>
        </header>
        <main id="main-content" tabIndex={-1} className="min-w-0 px-4 py-6 outline-none md:px-8 md:py-8 lg:px-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
