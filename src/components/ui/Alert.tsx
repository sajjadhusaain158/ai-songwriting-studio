import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const tones = {
  error: "border-rose-200/30 bg-rose-400/10 text-danger",
  warning: "border-amber-200/30 bg-amber-300/10 text-warn",
  info: "border-emerald-200/30 bg-emerald-300/10 text-ok",
} as const;

export function Alert({
  tone,
  children,
}: {
  tone: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-xl border px-3 py-2 text-sm leading-6", tones[tone])}
    >
      {children}
    </div>
  );
}
