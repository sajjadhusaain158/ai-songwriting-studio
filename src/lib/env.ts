import { z } from "zod";

const publicSchema = z.object({
  url: z.string().url(),
  key: z.string().min(1),
});

export type SupabaseEnv =
  | { status: "missing" }
  | { status: "invalid" }
  | { status: "ready"; url: string; key: string };

function cleanEnv(value: string | undefined) {
  const trimmed = value?.trim() ?? "";
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function readSupabaseEnv(): SupabaseEnv {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  // Supabase's current Next.js snippet names the browser key PUBLISHABLE_KEY.
  // Older projects and the Vercel integration still use ANON_KEY. Either key is the public client key.
  const key =
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  if (!url && !key) return { status: "missing" };

  const parsed = publicSchema.safeParse({ url, key });
  if (!parsed.success) return { status: "invalid" };

  return { status: "ready", url: parsed.data.url, key: parsed.data.key };
}

export function getPublicSupabaseEnv() {
  const env = readSupabaseEnv();
  return env.status === "ready" ? { url: env.url, key: env.key } : null;
}
