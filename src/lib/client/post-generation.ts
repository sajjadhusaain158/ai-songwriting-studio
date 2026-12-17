import { z } from "zod";
import { CLIENT_TIMEOUT_MS } from "@/lib/ai/limits";
import { containsProviderSecret } from "@/lib/ai/redact";
import type { GenerationSuccess } from "@/types/studio";

const successSchema = z.object({
  output: z.string().min(1),
  persisted: z.boolean(),
  warning: z.string().optional(),
  balance: z.number().int().nonnegative().optional(),
  id: z.string().uuid().optional(),
});

const failureSchema = z.object({
  error: z.string().min(1),
  code: z.string().optional(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
});

export type PostResult =
  | { ok: true; data: GenerationSuccess }
  | { ok: false; status: number; error: string; code?: string; fieldErrors: Record<string, string> };

function fallbackMessage(status: number) {
  if (status === 401) return "Sign in to generate.";
  if (status === 402) return "You do not have enough credits for this. Your balance was not changed.";
  if (status === 409) return "This generation is already running. Submit again to recover it.";
  if (status === 413) return "That request is too large. Shorten the text and try again.";
  if (status === 429) return "The model is busy. Wait a moment and try again.";
  if (status === 503) return "Generation is unavailable until the server is configured.";
  if (status === 504 || status === 0) return "The request timed out. Try again.";
  return "The request failed. Try again.";
}

function firstFieldErrors(fieldErrors?: Record<string, string[]>) {
  if (!fieldErrors) return {};

  return Object.fromEntries(
    Object.entries(fieldErrors)
      .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && Boolean(entry[1][0]))
      .map(([key, messages]) => [key, messages[0]]),
  );
}

async function readBody(response: Response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function postGeneration(url: string, body: unknown, idempotencyKey: string): Promise<PostResult> {
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      status: 0,
      error: timedOut
        ? "The request timed out. Submit the same draft again and it will not be charged twice."
        : "Network error. Submit the same draft again and it will not be charged twice.",
      fieldErrors: {},
    };
  }

  const payload = await readBody(response);

  if (response.ok) {
    const parsed = successSchema.safeParse(payload);
    if (!parsed.success) {
      return {
        ok: false,
        status: response.status,
        error: "The server returned an unexpected response.",
        fieldErrors: {},
      };
    }

    if (containsProviderSecret(parsed.data.output)) {
      return {
        ok: false,
        status: 502,
        error: "The model response was discarded.",
        fieldErrors: {},
      };
    }

    return { ok: true, data: parsed.data };
  }

  const parsed = failureSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      status: response.status,
      error: fallbackMessage(response.status),
      fieldErrors: {},
    };
  }

  return {
    ok: false,
    status: response.status,
    error: containsProviderSecret(parsed.data.error) ? "The request failed. Try again." : parsed.data.error,
    code: parsed.data.code,
    fieldErrors: firstFieldErrors(parsed.data.fieldErrors),
  };
}
