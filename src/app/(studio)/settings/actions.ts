"use server";

import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { displayNameSchema } from "@/lib/validations";

export async function updateDisplayName(
  _previous: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  const parsed = displayNameSchema.safeParse({
    displayName: formData.get("displayName"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a display name." };
  }

  const auth = await getAuthUser();

  if (auth.status === "unconfigured") {
    return { error: "Supabase is not configured, so your profile cannot be saved." };
  }

  if (auth.status === "unauthenticated") {
    return { error: "Sign in before updating your display name." };
  }

  if (auth.status === "error") {
    return { error: auth.message };
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName })
    .eq("id", auth.user.id)
    .select("id");

  if (error) {
    return {
      error: "Could not save your display name. Confirm the profiles table and update policy exist.",
    };
  }

  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) {
    return { error: "No profile row exists for this account, so the name was not saved." };
  }

  return { success: "Display name saved." };
}

export async function signOut() {
  const supabase = await createClient();

  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error("Sign out failed.");
    }
  }

  redirect("/login");
}
