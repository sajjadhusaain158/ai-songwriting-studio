import { z } from "zod";

const publicSchema = z.object({
  url: z.string().url(),
  key: z.string().min(1),
});

export type SupabaseEnv =
  | { status: "missing" }
  | { status: "invalid" }
  | { status: "ready"; url: string; key: string };

export function readSupabaseEnv(): SupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!url && !key) return { status: "missing" };

  const parsed = publicSchema.safeParse({ url, key });
  if (!parsed.success) return { status: "invalid" };

  return { status: "ready", url: parsed.data.url, key: parsed.data.key };
}

export function getPublicSupabaseEnv() {
  const env = readSupabaseEnv();
  return env.status === "ready" ? { url: env.url, key: env.key } : null;
}
