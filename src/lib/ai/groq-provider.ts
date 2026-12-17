import "server-only";
import Groq, { APIConnectionTimeoutError, APIError, AuthenticationError, RateLimitError } from "groq-sdk";
import { apiFailure } from "@/lib/api-errors";
import { AI_TIMEOUT_MS, DEFAULT_GROQ_MODEL, MAX_PROMPT_CHARS } from "@/lib/ai/limits";
import { containsProviderSecret } from "@/lib/ai/redact";
import type { AiCompletionRequest, AiCompletionResult, AiProvider } from "@/lib/ai/types";

function groqApiKey() {
  return process.env.GROQ_API_KEY?.trim() ?? "";
}

function selectedModel() {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
}

function providerSecrets() {
  const key = groqApiKey();
  return key ? [key] : [];
}

function sanitizeProviderMessage(message: string) {
  if (containsProviderSecret(message, providerSecrets()) || /api[_ ]?key|bearer\s+/i.test(message)) {
    return "Groq rejected the request. Check GROQ_API_KEY and GROQ_MODEL.";
  }

  const clean = message.replace(/\s+/g, " ").trim();
  return (clean || "Groq could not complete this request.").slice(0, 240);
}

function usesReasoningControls(model: string) {
  return model.startsWith("openai/gpt-oss") || model.startsWith("qwen/");
}

function readAnswer(content: string | null | undefined) {
  const text = content?.replace(/<think>[\s\S]*?<\/think>/gi, "").trim() ?? "";
  if (!text || containsProviderSecret(text, providerSecrets())) return "";
  return text;
}

export const groqProvider: AiProvider = {
  id: "groq",
  label: "Groq",

  isConfigured() {
    return groqApiKey().length > 0;
  },

  modelName() {
    return selectedModel();
  },

  configurationError() {
    return "Groq is not configured. Add GROQ_API_KEY on the server and try again.";
  },

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const apiKey = groqApiKey();
    if (!apiKey) {
      return apiFailure(503, this.configurationError(), "UNCONFIGURED");
    }

    const prompt = `${request.instructions.trim()}\n\n${request.input.trim()}`;
    if (prompt.length > MAX_PROMPT_CHARS) {
      return apiFailure(413, "That brief is too long. Shorten it and try again.", "BAD_REQUEST");
    }

    const model = selectedModel();
    const client = new Groq({ apiKey, timeout: AI_TIMEOUT_MS });

    try {
      const completion = await client.chat.completions.create({
        model,
        temperature: 0.7,
        max_completion_tokens: request.maxOutputTokens,
        messages: [{ role: "user", content: prompt }],
        ...(request.responseSchema
          ? {
              response_format: {
                type: "json_schema" as const,
                json_schema: {
                  name: request.responseSchema.name,
                  description: request.responseSchema.description,
                  strict: true,
                  schema: request.responseSchema.schema,
                },
              },
            }
          : {}),
        ...(usesReasoningControls(model)
          ? { reasoning_effort: "low" as const, reasoning_format: "hidden" as const }
          : {}),
      });

      const output = readAnswer(completion.choices[0]?.message?.content);
      if (!output) {
        return apiFailure(502, "Groq returned an empty response. Try again.", "UPSTREAM");
      }

      return { ok: true, output, provider: this.id, model };
    } catch (error) {
      console.error(
        "Groq request failed:",
        sanitizeProviderMessage(error instanceof Error ? error.message : "Unknown error"),
      );

      if (error instanceof AuthenticationError) {
        return apiFailure(502, "Groq rejected the API key. Check GROQ_API_KEY.", "UPSTREAM");
      }

      if (error instanceof RateLimitError) {
        return apiFailure(429, "Groq rate-limited this request. Wait a moment and try again.", "UPSTREAM");
      }

      if (error instanceof APIConnectionTimeoutError) {
        return apiFailure(504, "Groq took too long to respond. Try again.", "UPSTREAM");
      }

      if (error instanceof APIError) {
        return apiFailure(502, sanitizeProviderMessage(error.message), "UPSTREAM");
      }

      return apiFailure(502, "Groq could not complete this request. Try again.", "UPSTREAM");
    }
  },
};
