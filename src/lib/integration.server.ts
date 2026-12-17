import "server-only";
import { connection } from "next/server";
import { getAiProvider } from "@/lib/ai";
import { readSupabaseEnv } from "@/lib/env";

export type IntegrationReport = {
  supabase:
    | { state: "missing"; missing: string[] }
    | { state: "invalid" }
    | { state: "unreachable" }
    | { state: "rejected"; status: number }
    | { state: "reachable" };
  groqConfigured: boolean;
  groqModel: string | null;
  providerLabel: string;
  providerReady: boolean;
  providerMessage: string;
  nodeEnv: string;
};

export async function getIntegrationReport(): Promise<IntegrationReport> {
  await connection();
  const env = readSupabaseEnv();
  const provider = getAiProvider();
  const providerReady = provider.isConfigured();
  const report: IntegrationReport = {
    supabase: { state: "missing", missing: [] },
    groqConfigured: provider.id === "groq" && providerReady,
    groqModel: provider.id === "groq" ? provider.modelName() : null,
    providerLabel: provider.label,
    providerReady,
    providerMessage: providerReady
      ? `${provider.label} is ready${provider.modelName() ? ` with ${provider.modelName()}` : ""}. Credits are reserved before the model runs.`
      : provider.configurationError(),
    nodeEnv: process.env.NODE_ENV ?? "development",
  };

  if (env.status === "missing") {
    report.supabase = {
      state: "missing",
      missing: [
        !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ? "NEXT_PUBLIC_SUPABASE_URL" : "",
        !(
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
        )
          ? "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
          : "",
      ].filter(Boolean),
    };
    return report;
  }

  if (env.status === "invalid") {
    report.supabase = { state: "invalid" };
    return report;
  }

  try {
    const endpoint = `${env.url.replace(/\/$/, "")}/auth/v1/health`;
    const response = await fetch(endpoint, {
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${env.key}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    report.supabase = response.ok
      ? { state: "reachable" }
      : { state: "rejected", status: response.status };
  } catch {
    report.supabase = { state: "unreachable" };
  }

  return report;
}
