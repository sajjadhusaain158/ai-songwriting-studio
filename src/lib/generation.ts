import "server-only";
import { apiFailure, type ApiErrorCode } from "@/lib/api-errors";
import { getAiProvider } from "@/lib/ai";
import type { AiResponseSchema } from "@/lib/ai/types";
import { lyricResponseSchema, musicResponseSchema, presentLyrics, presentMusicPrompt } from "@/lib/ai/present";
import { parseIdempotencyKey } from "@/lib/credits";
import { createCreditGateway } from "@/lib/credits/gateway";
import { generateWithCredits, type ModelResult } from "@/lib/credits/workflow";
import { getAuthUser } from "@/lib/data";
import { LYRIC_INSTRUCTIONS, lyricUserPrompt, MUSIC_INSTRUCTIONS, musicUserPrompt } from "@/lib/prompts";
import type { GenerationType, LyricInput, MusicPromptInput } from "@/types/studio";

const MAX_TOKENS = 2_048;

const ERROR_CODES: readonly ApiErrorCode[] = [
  "VALIDATION",
  "UNCONFIGURED",
  "UNAUTHENTICATED",
  "INSUFFICIENT_CREDITS",
  "UPSTREAM",
  "PERSISTENCE",
  "BAD_REQUEST",
  "PAYLOAD_TOO_LARGE",
  "CONFLICT",
];

function asErrorCode(code: string): ApiErrorCode {
  return ERROR_CODES.find((item) => item === code) ?? "UPSTREAM";
}

async function runGeneration(input: {
  type: GenerationType;
  payload: LyricInput | MusicPromptInput;
  idempotencyKey: string | null;
  instructions: string;
  prompt: string;
  schema: AiResponseSchema;
  present: (raw: string) => { ok: true; text: string } | { ok: false; error: string };
}) {
  const key = parseIdempotencyKey(input.idempotencyKey);
  if (!key) {
    return apiFailure(400, "Send an Idempotency-Key header with a UUID.", "BAD_REQUEST");
  }

  const auth = await getAuthUser();
  if (auth.status === "unconfigured") {
    return apiFailure(
      503,
      "Sign-in and credits require Supabase. Generation stays off until then.",
      "UNCONFIGURED",
    );
  }
  if (auth.status === "unauthenticated") {
    return apiFailure(401, "Sign in to generate.", "UNAUTHENTICATED");
  }
  if (auth.status === "error") {
    return apiFailure(503, auth.message, "PERSISTENCE");
  }

  const provider = getAiProvider();
  const result = await generateWithCredits({
    type: input.type,
    payload: input.payload,
    idempotencyKey: key,
    gateway: createCreditGateway(auth.supabase),
    present: input.present,
    complete: async (): Promise<ModelResult> => {
      const completed = await provider.complete({
        instructions: input.instructions,
        input: input.prompt,
        maxOutputTokens: MAX_TOKENS,
        responseSchema: input.schema,
      });

      if (!completed.ok) {
        return {
          ok: false,
          status: completed.status,
          error: completed.body.error,
          code: asErrorCode(completed.body.code),
        };
      }

      return { ok: true, output: completed.output };
    },
  });

  if (!result.ok) return apiFailure(result.status, result.error, asErrorCode(result.code));
  return result;
}

export function generateLyrics(payload: LyricInput, idempotencyKey: string | null) {
  return runGeneration({
    type: "lyrics",
    payload,
    idempotencyKey,
    instructions: LYRIC_INSTRUCTIONS,
    prompt: lyricUserPrompt(payload),
    schema: lyricResponseSchema,
    present: presentLyrics,
  });
}

export function generateMusicPrompt(payload: MusicPromptInput, idempotencyKey: string | null) {
  return runGeneration({
    type: "music_prompt",
    payload,
    idempotencyKey,
    instructions: MUSIC_INSTRUCTIONS,
    prompt: musicUserPrompt(payload),
    schema: musicResponseSchema,
    present: presentMusicPrompt,
  });
}
