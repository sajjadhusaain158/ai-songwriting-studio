import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { CreditGateway, FinalizeResult, ReleaseResult, ReserveResult } from "@/lib/credits/workflow";
import type { GenerationType } from "@/types/studio";

const reserveRow = z.object({
  reservation_id: z.string().uuid(),
  outcome: z.enum(["created", "replay_success", "in_progress", "replay_failure"]),
  amount: z.coerce.number().int().positive(),
  balance: z.coerce.number().int().nonnegative(),
  generation_id: z.string().uuid().nullable(),
  output: z.string().nullable(),
  error_code: z.string().nullable(),
});

const finalizeRow = z.object({
  generation_id: z.string().uuid(),
  balance: z.coerce.number().int().nonnegative(),
  output: z.string().min(1),
});

const releaseRow = z.object({
  balance: z.coerce.number().int().nonnegative(),
  status: z.enum(["released", "already_released", "already_finalized"]),
});

function firstRow(data: unknown) {
  return Array.isArray(data) ? data[0] : data;
}

function messageOf(error: { message: string; code?: string }) {
  return `${error.code ?? ""} ${error.message}`.toLowerCase();
}

function reserveFailure(error: { message: string; code?: string }): ReserveResult {
  const message = messageOf(error);
  if (message.includes("insufficient credits") || message.includes("p0001")) {
    return { outcome: "insufficient" };
  }
  if (message.includes("not authenticated") || message.includes("28000")) {
    return { outcome: "unauthenticated" };
  }
  if (message.includes("credit balance is missing")) {
    return {
      outcome: "unavailable",
      message: "Your credit balance row is missing. Apply the latest database migration.",
    };
  }
  return { outcome: "unavailable", message: "Credits could not be reserved. Nothing was charged." };
}

export function createCreditGateway(supabase: SupabaseClient): CreditGateway {
  return {
    async reserve(input: { type: GenerationType; idempotencyKey: string }): Promise<ReserveResult> {
      const { data, error } = await supabase.rpc("reserve_generation_credits", {
        p_type: input.type,
        p_idempotency_key: input.idempotencyKey,
      });

      if (error) return reserveFailure(error);

      const parsed = reserveRow.safeParse(firstRow(data));
      if (!parsed.success) {
        return { outcome: "unavailable", message: "The credit reservation came back in an unexpected shape." };
      }

      const row = parsed.data;
      if (row.outcome === "created") {
        return {
          outcome: "created",
          reservationId: row.reservation_id,
          amount: row.amount,
          balance: row.balance,
        };
      }

      if (row.outcome === "in_progress") {
        return { outcome: "in_progress", reservationId: row.reservation_id };
      }

      if (row.outcome === "replay_failure") {
        return {
          outcome: "replay_failure",
          balance: row.balance,
          errorCode: row.error_code ?? "RELEASED",
        };
      }

      if (!row.generation_id || !row.output) {
        return { outcome: "unavailable", message: "The saved generation could not be read back." };
      }

      return {
        outcome: "replay_success",
        reservationId: row.reservation_id,
        amount: row.amount,
        balance: row.balance,
        generationId: row.generation_id,
        output: row.output,
      };
    },

    async finalize(input: { reservationId: string; payload: unknown; output: string }): Promise<FinalizeResult> {
      const { data, error } = await supabase.rpc("finalize_generation", {
        p_reservation_id: input.reservationId,
        p_input: input.payload,
        p_output: input.output,
      });

      if (error) return { ok: false, message: "The generation could not be saved." };
      const parsed = finalizeRow.safeParse(firstRow(data));
      if (!parsed.success) return { ok: false, message: "The saved generation came back in an unexpected shape." };

      return {
        ok: true,
        generationId: parsed.data.generation_id,
        balance: parsed.data.balance,
        output: parsed.data.output,
      };
    },

    async release(input: { reservationId: string; errorCode: string }): Promise<ReleaseResult> {
      const { data, error } = await supabase.rpc("release_generation_credits", {
        p_reservation_id: input.reservationId,
        p_error_code: input.errorCode,
      });

      if (error) return { ok: false, message: "The credit hold could not be released." };
      const parsed = releaseRow.safeParse(firstRow(data));
      if (!parsed.success) return { ok: false, message: "The credit release came back in an unexpected shape." };

      return { ok: true, balance: parsed.data.balance, status: parsed.data.status };
    },
  };
}
