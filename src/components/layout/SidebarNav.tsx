"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock3, LayoutDashboard, Music2, PenLine, Settings } from "lucide-react";
import { cn } from "@/lib/cn";
import { NAV_ITEMS, type NavHref } from "@/lib/navigation";

const ICONS = {
  "/dashboard": LayoutDashboard,
  "/lyrics": PenLine,
  "/music": Music2,
  "/history": Clock3,
  "/settings": Settings,
} satisfies Record<NavHref, typeof LayoutDashboard>;

export function SidebarNav({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();

  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        const Icon = ICONS[item.href];

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                active ? "bg-violet/20 text-ink" : "text-muted hover:bg-white/5 hover:text-ink",
              )}
            >
              <Icon aria-hidden className={cn("size-4 shrink-0", active && "text-violet-2")} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
