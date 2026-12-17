import { apiFailure, readJsonBody } from "@/lib/api-errors";
import { generateLyrics } from "@/lib/generation";
import { lyricSchema, zodFieldErrorLists } from "@/lib/validations";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = lyricSchema.safeParse(body.value);
  if (!parsed.success) {
    const failure = apiFailure(
      422,
      "Check the highlighted fields and try again.",
      "VALIDATION",
      zodFieldErrorLists(parsed.error),
    );
    return Response.json(failure.body, { status: failure.status });
  }

  const result = await generateLyrics(parsed.data, request.headers.get("idempotency-key"));

  return Response.json(result.body, { status: result.ok ? 200 : result.status });
}
