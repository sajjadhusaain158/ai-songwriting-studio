import { containsProviderSecret } from "@/lib/ai/redact";
import { generationCost } from "@/lib/credits";
import type { GenerationSuccess, GenerationType } from "@/types/studio";

export type ReserveResult =
  | { outcome: "created"; reservationId: string; amount: number; balance: number }
  | {
      outcome: "replay_success";
      reservationId: string;
      amount: number;
      balance: number;
      generationId: string;
      output: string;
    }
  | { outcome: "in_progress"; reservationId: string }
  | { outcome: "replay_failure"; balance: number; errorCode: string }
  | { outcome: "insufficient" }
  | { outcome: "unauthenticated" }
  | { outcome: "unavailable"; message: string };

export type FinalizeResult =
  | { ok: true; generationId: string; balance: number; output: string }
  | { ok: false; message: string };

export type ReleaseResult =
  | { ok: true; balance: number; status: "released" | "already_released" | "already_finalized" }
  | { ok: false; message: string };

export type CreditGateway = {
  reserve(input: { type: GenerationType; idempotencyKey: string }): Promise<ReserveResult>;
  finalize(input: { reservationId: string; payload: unknown; output: string }): Promise<FinalizeResult>;
  release(input: { reservationId: string; errorCode: string }): Promise<ReleaseResult>;
};

export type ModelResult =
  | { ok: true; output: string }
  | { ok: false; status: number; error: string; code: GenerationFailure["code"] };

export type GenerationFailure = {
  ok: false;
  status: number;
  error: string;
  code:
    | "VALIDATION"
    | "UNCONFIGURED"
    | "UNAUTHENTICATED"
    | "INSUFFICIENT_CREDITS"
    | "UPSTREAM"
    | "PERSISTENCE"
    | "BAD_REQUEST"
    | "PAYLOAD_TOO_LARGE"
    | "CONFLICT";
};

export type WorkflowResult = { ok: true; body: GenerationSuccess } | GenerationFailure;

function failure(status: number, error: string, code: GenerationFailure["code"]): GenerationFailure {
  return {
    ok: false,
    status,
    error: containsProviderSecret(error) ? "The model request failed. Try again." : error,
    code,
  };
}

function saved(output: string, balance: number, id: string): WorkflowResult {
  if (containsProviderSecret(output)) {
    return failure(502, "The model response was discarded.", "UPSTREAM");
  }

  return {
    ok: true,
    body: {
      output,
      persisted: true,
      balance,
      id,
    },
  };
}

async function refundHold(
  gateway: CreditGateway,
  reservationId: string,
  errorCode: string,
): Promise<"refunded" | "finalized" | "uncertain"> {
  try {
    const released = await gateway.release({ reservationId, errorCode });
    if (!released.ok) return "uncertain";
    if (released.status === "already_finalized") return "finalized";
    return "refunded";
  } catch (error) {
    console.error("Could not release reserved credits:", error instanceof Error ? error.message : "Unknown error");
    return "uncertain";
  }
}

export async function generateWithCredits(input: {
  type: GenerationType;
  payload: unknown;
  idempotencyKey: string;
  gateway: CreditGateway;
  complete: () => Promise<ModelResult>;
  present: (raw: string) => { ok: true; text: string } | { ok: false; error: string };
}): Promise<WorkflowResult> {
  let reserved: ReserveResult;

  try {
    reserved = await input.gateway.reserve({
      type: input.type,
      idempotencyKey: input.idempotencyKey,
    });
  } catch (error) {
    console.error("Could not reserve credits:", error instanceof Error ? error.message : "Unknown error");
    return failure(503, "Credits could not be reserved. Nothing was charged.", "PERSISTENCE");
  }

  if (reserved.outcome === "unauthenticated") {
    return failure(401, "Sign in to generate.", "UNAUTHENTICATED");
  }

  if (reserved.outcome === "unavailable") {
    return failure(503, reserved.message, "PERSISTENCE");
  }

  if (reserved.outcome === "insufficient") {
    const cost = generationCost(input.type);
    return failure(
      402,
      `You need ${cost} credits for this. Your balance was not changed.`,
      "INSUFFICIENT_CREDITS",
    );
  }

  if (reserved.outcome === "in_progress") {
    return failure(409, "This generation is already running. Submit again to recover it.", "CONFLICT");
  }

  if (reserved.outcome === "replay_failure") {
    return failure(502, "This request already failed. Change the draft or submit a new one.", "UPSTREAM");
  }

  if (reserved.outcome === "replay_success") {
    return saved(reserved.output, reserved.balance, reserved.generationId);
  }

  const completed = await input.complete();
  if (completed.ok && containsProviderSecret(completed.output)) {
    const refund = await refundHold(input.gateway, reserved.reservationId, "UPSTREAM");
    if (refund === "finalized") return recoverFinalized(input);
    return failure(502, "The model response was discarded.", "UPSTREAM");
  }

  if (!completed.ok) {
    const refund = await refundHold(input.gateway, reserved.reservationId, completed.code);
    if (refund === "finalized") {
      return recoverFinalized(input);
    }
    if (refund === "uncertain") {
      return failure(
        completed.status,
        `${completed.error} The credit hold could not be confirmed. It expires automatically if the generation was not saved.`,
        completed.code,
      );
    }
    return failure(completed.status, completed.error, completed.code);
  }

  const presented = input.present(completed.output);
  if (presented.ok && containsProviderSecret(presented.text)) {
    const refund = await refundHold(input.gateway, reserved.reservationId, "UPSTREAM");
    if (refund === "finalized") return recoverFinalized(input);
    return failure(502, "The model response was discarded.", "UPSTREAM");
  }

  if (!presented.ok) {
    const refund = await refundHold(input.gateway, reserved.reservationId, "UPSTREAM");
    if (refund === "finalized") return recoverFinalized(input);
    return failure(502, presented.error, "UPSTREAM");
  }

  let savedResult: FinalizeResult;
  try {
    savedResult = await input.gateway.finalize({
      reservationId: reserved.reservationId,
      payload: input.payload,
      output: presented.text,
    });
  } catch (error) {
    console.error("Could not save generation:", error instanceof Error ? error.message : "Unknown error");
    savedResult = { ok: false, message: "The database did not confirm the save." };
  }

  if (!savedResult.ok) {
    const refund = await refundHold(input.gateway, reserved.reservationId, "PERSISTENCE");
    if (refund === "finalized") return recoverFinalized(input);
    if (refund === "uncertain") {
      return failure(
        409,
        "The result could not be saved. Submit the same draft again so a saved copy is not charged twice.",
        "CONFLICT",
      );
    }
    return failure(503, "The result could not be saved. Reserved credits were released.", "PERSISTENCE");
  }

  return saved(savedResult.output, savedResult.balance, savedResult.generationId);
}

async function recoverFinalized(input: {
  type: GenerationType;
  idempotencyKey: string;
  gateway: CreditGateway;
}): Promise<WorkflowResult> {
  try {
    const again = await input.gateway.reserve({
      type: input.type,
      idempotencyKey: input.idempotencyKey,
    });
    if (again.outcome === "replay_success") {
      return saved(again.output, again.balance, again.generationId);
    }
  } catch (error) {
    console.error("Could not recover a saved generation:", error instanceof Error ? error.message : "Unknown error");
  }

  return failure(409, "This generation was already saved. Check History.", "CONFLICT");
}
