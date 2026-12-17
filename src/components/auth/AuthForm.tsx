"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { mapAuthError } from "@/lib/auth-errors";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { getPublicSupabaseEnv } from "@/lib/env";
import { focusFirstField, signInSchema, signUpSchema, zodFieldErrors } from "@/lib/validations";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const configured = getPublicSupabaseEnv() !== null;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const formData = new FormData(event.currentTarget);
    const values = {
      displayName: String(formData.get("displayName") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    };

    if (mode === "sign-in") {
      const parsed = signInSchema.safeParse(values);
      if (!parsed.success) {
        const errors = zodFieldErrors(parsed.error);
        setFieldErrors(errors);
        focusFirstField(errors);
        return;
      }

      const supabase = createBrowserSupabase();
      if (!supabase) {
        setFormError("Supabase is not configured, so sign in cannot run.");
        return;
      }

      setFieldErrors({});
      setLoading(true);
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      setLoading(false);

      if (error) {
        setFormError(mapAuthError(error.message));
        return;
      }

      router.push("/dashboard");
      router.refresh();
      return;
    }

    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) {
      const errors = zodFieldErrors(parsed.error);
      setFieldErrors(errors);
      focusFirstField(errors);
      return;
    }

    const supabase = createBrowserSupabase();
    if (!supabase) {
      setFormError("Supabase is not configured, so account creation cannot run.");
      return;
    }

    setFieldErrors({});
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: parsed.data.displayName
        ? { data: { display_name: parsed.data.displayName } }
        : undefined,
    });
    setLoading(false);

    if (error) {
      setFormError(mapAuthError(error.message));
      return;
    }

    if (!data.session) {
      setNotice("Account created. Check your email for a confirmation link, then sign in.");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      {!configured ? (
        <Alert tone="warning">
          Supabase environment variables are missing or invalid. Authentication stays disabled until they are set.
        </Alert>
      ) : null}
      {formError ? <Alert tone="error">{formError}</Alert> : null}
      {notice ? <Alert tone="info">{notice}</Alert> : null}
      <fieldset disabled={!configured || loading} className="space-y-5 disabled:opacity-70">
        {mode === "sign-up" ? (
          <TextField
            id="displayName"
            label="Display name"
            hint="Optional. Up to 80 characters."
            error={fieldErrors.displayName}
            autoComplete="nickname"
            maxLength={80}
          />
        ) : null}
        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          error={fieldErrors.email}
        />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          hint={mode === "sign-up" ? "At least 8 characters." : undefined}
          error={fieldErrors.password}
        />
        {mode === "sign-up" ? (
          <TextField
            id="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            error={fieldErrors.confirmPassword}
          />
        ) : null}
      </fieldset>
      <Button type="submit" loading={loading} disabled={!configured}>
        {loading ? "Please wait" : mode === "sign-in" ? "Sign in" : "Create account"}
      </Button>
    </form>
  );
}
