import { z } from "zod";
import type { GenerationType } from "@/types/studio";

/** New accounts receive this many credits from handle_new_user. */
export const SIGNUP_CREDITS = 10;

/** Server-side prices. The database table generation_prices is the charge that is reserved. */
export const GENERATION_COSTS = {
  lyrics: 5,
  music_prompt: 2,
} as const satisfies Record<GenerationType, number>;

export function generationCost(type: GenerationType) {
  return GENERATION_COSTS[type];
}

export function formatCreditCount(balance: number) {
  return `${balance} ${balance === 1 ? "credit" : "credits"}`;
}

const idempotencyKey = z.string().uuid();

export function parseIdempotencyKey(value: string | null) {
  const parsed = idempotencyKey.safeParse(value?.trim() ?? "");
  return parsed.success ? parsed.data : null;
}
