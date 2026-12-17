import { apiFailure, readJsonBody } from "@/lib/api-errors";
import { generateMusicPrompt } from "@/lib/generation";
import { musicPromptSchema, zodFieldErrorLists } from "@/lib/validations";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = musicPromptSchema.safeParse(body.value);
  if (!parsed.success) {
    const failure = apiFailure(
      422,
      "Check the highlighted fields and try again.",
      "VALIDATION",
      zodFieldErrorLists(parsed.error),
    );
    return Response.json(failure.body, { status: failure.status });
  }

  const result = await generateMusicPrompt(parsed.data, request.headers.get("idempotency-key"));

  return Response.json(result.body, { status: result.ok ? 200 : result.status });
}
