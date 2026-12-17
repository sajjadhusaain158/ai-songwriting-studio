"use client";

import { useActionState } from "react";
import { updateDisplayName } from "@/app/(studio)/settings/actions";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";

export function SettingsForm({ initialDisplayName }: { initialDisplayName: string }) {
  const [state, action, pending] = useActionState(updateDisplayName, {});

  return (
    <form action={action} className="space-y-4">
      <TextField
        id="displayName"
        name="displayName"
        label="Display name"
        hint="1 to 80 characters. Saved to your Supabase profile."
        defaultValue={initialDisplayName}
        maxLength={80}
        autoComplete="nickname"
        required
      />
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state.success ? <Alert tone="info">{state.success}</Alert> : null}
      <Button type="submit" loading={pending}>
        {pending ? "Saving" : "Save display name"}
      </Button>
    </form>
  );
}
