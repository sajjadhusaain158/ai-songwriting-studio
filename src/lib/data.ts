import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { z } from "zod";
import { historyOffset, parseGenerationRows } from "@/lib/generations";
import { createClient } from "@/lib/supabase/server";
import type {
  DashboardData,
  GenerationType,
  HistoryData,
  LoadState,
  StudioAccount,
} from "@/types/studio";

type ServerClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

function isNetworkError(message: string) {
  const value = message.toLowerCase();
  return (
    value.includes("fetch") ||
    value.includes("network") ||
    value.includes("timeout") ||
    value.includes("econnrefused") ||
    value.includes("enotfound")
  );
}

export const getAuthUser = cache(async () => {
  await connection();
  const supabase = await createClient();

  if (!supabase) {
    return { status: "unconfigured" as const };
  }

  const { data, error } = await supabase.auth.getUser();

  if (error) {
    if (isNetworkError(error.message)) {
      return {
        status: "error" as const,
        message: "Could not reach Supabase to verify your session.",
      };
    }

    return { status: "unauthenticated" as const };
  }

  if (!data.user) return { status: "unauthenticated" as const };

  return { status: "ok" as const, supabase, user: data.user };
});

export const getAccount = cache(async (): Promise<LoadState<StudioAccount>> => {
  const auth = await getAuthUser();

  if (auth.status === "unconfigured") {
    return {
      status: "unconfigured",
      message:
        "Add NEXT_PUBLIC_SUPABASE_URL and either NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY before signing in.",
    };
  }

  if (auth.status === "unauthenticated") return { status: "unauthenticated" };
  if (auth.status === "error") return { status: "error", message: auth.message };

  const { data, error } = await auth.supabase
    .from("profiles")
    .select("display_name")
    .eq("id", auth.user.id)
    .maybeSingle();

  let displayName: string | null = null;
  let profileWarning: string | null = null;

  if (error) {
    profileWarning = "Your profile row could not be read.";
  } else if (!data) {
    profileWarning =
      "No profile row exists for this account. Apply the database migration so the signup trigger can create one.";
  } else {
    const parsed = z.object({ display_name: z.string().nullable() }).safeParse(data);
    if (!parsed.success) {
      profileWarning = "The profile row returned by Supabase was not valid.";
    } else {
      displayName = parsed.data.display_name;
    }
  }

  return {
    status: "ok",
    data: {
      id: auth.user.id,
      email: auth.user.email ?? null,
      displayName,
      profileWarning,
    },
  };
});

export const getCreditBalance = cache(
  async (): Promise<LoadState<{ balance: number; updatedAt: string | null }>> => {
    const auth = await getAuthUser();

    if (auth.status === "unconfigured") {
      return {
        status: "unconfigured",
        message: "Add the Supabase URL and anon key to read credits.",
      };
    }

    if (auth.status === "unauthenticated") return { status: "unauthenticated" };
    if (auth.status === "error") return { status: "error", message: auth.message };

    const { data, error } = await auth.supabase
      .from("credit_balances")
      .select("balance, updated_at")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (error) {
      return {
        status: "error",
        message: "Could not read your credit balance. Confirm the credit_balances table exists.",
      };
    }

    if (!data) {
      return { status: "error", message: "No credit balance is stored for this account." };
    }

    const parsed = z
      .object({
        balance: z.number().int().nonnegative(),
        updated_at: z.string().nullable(),
      })
      .safeParse(data);

    if (!parsed.success) {
      return { status: "error", message: "The credit balance returned by Supabase was not valid." };
    }

    return {
      status: "ok",
      data: { balance: parsed.data.balance, updatedAt: parsed.data.updated_at },
    };
  },
);

async function countGenerations(
  supabase: ServerClient,
  userId: string,
  type: GenerationType,
): Promise<LoadState<number>> {
  const { count, error } = await supabase
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("type", type);

  if (error || typeof count !== "number" || count < 0) {
    return { status: "error", message: "Could not count saved generations." };
  }

  return { status: "ok", data: count };
}

export const listGenerations = cache(
  async (
    type: "all" | GenerationType,
    page: number,
    pageSize: number,
  ): Promise<LoadState<HistoryData>> => {
    const auth = await getAuthUser();

    if (auth.status === "unconfigured") {
      return {
        status: "unconfigured",
        message: "Connect Supabase to store and read generation history.",
      };
    }

    if (auth.status === "unauthenticated") return { status: "unauthenticated" };
    if (auth.status === "error") return { status: "error", message: auth.message };

    const safePage = page < 1 ? 1 : page;
    const safeSize = pageSize < 1 ? 1 : pageSize;
    const { from, to } = historyOffset(safePage, safeSize);
    let query = auth.supabase
      .from("generations")
      .select("id, type, input, output, created_at", { count: "exact" })
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (type !== "all") {
      query = query.eq("type", type);
    }

    const { data, error, count } = await query;

    if (error) {
      return {
        status: "error",
        message: "Could not read history. Confirm the generations table and policies exist.",
      };
    }

    if (typeof count !== "number" || count < 0) {
      return { status: "error", message: "History did not include a row count." };
    }

    const parsed = parseGenerationRows(data);
    if (!parsed.records) {
      return { status: "error", message: "History came back in an unexpected shape." };
    }

    return {
      status: "ok",
      data: {
        entries: parsed.records,
        page: safePage,
        pageSize: safeSize,
        total: count,
        skipped: parsed.skipped,
      },
    };
  },
);

export const getDashboard = cache(async (): Promise<LoadState<DashboardData>> => {
  const auth = await getAuthUser();

  if (auth.status === "unconfigured") {
    return { status: "unconfigured", message: "Connect Supabase to load credits and history." };
  }

  if (auth.status === "unauthenticated") return { status: "unauthenticated" };
  if (auth.status === "error") return { status: "error", message: auth.message };

  const [credits, lyricCount, musicCount, recent] = await Promise.all([
    getCreditBalance(),
    countGenerations(auth.supabase, auth.user.id, "lyrics"),
    countGenerations(auth.supabase, auth.user.id, "music_prompt"),
    listGenerations("all", 1, 5),
  ]);

  if (credits.status !== "ok") return credits;
  if (lyricCount.status !== "ok") return lyricCount;
  if (musicCount.status !== "ok") return musicCount;
  if (recent.status !== "ok") return recent;

  return {
    status: "ok",
    data: {
      balance: credits.data.balance,
      lyricCount: lyricCount.data,
      musicCount: musicCount.data,
      recent: recent.data.entries,
    },
  };
});
