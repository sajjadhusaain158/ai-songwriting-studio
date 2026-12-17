import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { AppShell } from "@/components/layout/AppShell";
import { CreditBalance } from "@/components/layout/CreditBalance";
import { AccountSkeleton, CreditSkeleton } from "@/components/ui/Skeleton";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      credit={
        <Suspense fallback={<CreditSkeleton />}>
          <CreditBalance />
        </Suspense>
      }
      compactCredit={
        <Suspense fallback={<CreditSkeleton compact />}>
          <CreditBalance compact />
        </Suspense>
      }
      account={
        <Suspense fallback={<AccountSkeleton />}>
          <AccountMenu />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
