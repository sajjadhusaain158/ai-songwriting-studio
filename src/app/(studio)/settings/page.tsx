import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { AccountSettings } from "@/components/settings/AccountSettings";
import { IntegrationStatus } from "@/components/settings/IntegrationStatus";
import { Card } from "@/components/ui/Card";
import { SIGNUP_CREDITS, generationCost } from "@/lib/credits";
import { PanelSkeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = {
  title: "Settings",
  description: "Account, credits, and integration status for MelodyAI.",
};

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="See whether Supabase and Groq are configured, and update the display name stored on your profile."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Suspense fallback={<PanelSkeleton label="Loading account" />}>
          <AccountSettings />
        </Suspense>
        <Suspense fallback={<PanelSkeleton label="Checking integrations" />}>
          <IntegrationStatus />
        </Suspense>
      </div>
      <Card className="mt-4">
        <h2 className="font-display text-xl text-ink">Credits</h2>
        <div className="mt-3 space-y-3 text-sm leading-6 text-muted">
          <p>
            New accounts start with {SIGNUP_CREDITS} credits. Lyrics cost {generationCost("lyrics")} and a music
            prompt costs {generationCost("music_prompt")}.
          </p>
          <p>
            The app reserves those credits before calling the model, then records the deduction when the result is
            saved. If generation fails, the hold is returned and no credit transaction is recorded.
          </p>
        </div>
      </Card>
    </>
  );
}
