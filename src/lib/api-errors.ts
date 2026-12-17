import "server-only";
import { MAX_REQUEST_BYTES } from "@/lib/ai/limits";

export type ApiErrorCode =
  | "VALIDATION"
  | "UNCONFIGURED"
  | "UNAUTHENTICATED"
  | "INSUFFICIENT_CREDITS"
  | "UPSTREAM"
  | "PERSISTENCE"
  | "BAD_REQUEST"
  | "PAYLOAD_TOO_LARGE"
  | "CONFLICT";

export type ApiFailure = {
  error: string;
  code: ApiErrorCode;
  fieldErrors?: Record<string, string[]>;
};

export function apiFailure(
  status: number,
  error: string,
  code: ApiErrorCode,
  fieldErrors?: Record<string, string[]>,
) {
  const body: ApiFailure = { error, code };
  if (fieldErrors && Object.keys(fieldErrors).length > 0) {
    body.fieldErrors = fieldErrors;
  }

  return { ok: false as const, status, body };
}

function bodyError(status: number, error: string, code: ApiErrorCode) {
  return {
    ok: false as const,
    response: Response.json({ error, code }, { status }),
  };
}

export async function readJsonBody(request: Request) {
  const declared = request.headers.get("content-length");
  if (declared !== null) {
    const size = Number(declared);
    if (!Number.isInteger(size) || size < 0) {
      return bodyError(400, "The request body must be JSON.", "BAD_REQUEST");
    }
    if (size > MAX_REQUEST_BYTES) {
      return bodyError(413, "That request is too large. Shorten the text and try again.", "PAYLOAD_TOO_LARGE");
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return bodyError(400, "The request body must be JSON.", "BAD_REQUEST");
  }

  const decoder = new TextDecoder();
  let received = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return bodyError(413, "That request is too large. Shorten the text and try again.", "PAYLOAD_TOO_LARGE");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch {
    return bodyError(400, "The request body must be JSON.", "BAD_REQUEST");
  }

  if (!text.trim()) {
    return bodyError(400, "The request body must be JSON.", "BAD_REQUEST");
  }

  try {
    return { ok: true as const, value: JSON.parse(text) as unknown };
  } catch {
    return bodyError(400, "The request body must be JSON.", "BAD_REQUEST");
  }
}
