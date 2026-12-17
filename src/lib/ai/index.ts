import "server-only";
import { apiFailure } from "@/lib/api-errors";
import { groqProvider } from "@/lib/ai/groq-provider";
import type { AiCompletionRequest, AiCompletionResult, AiProvider } from "@/lib/ai/types";

class UnsupportedProvider implements AiProvider {
  readonly id: string;
  readonly label: string;

  constructor(id: string) {
    this.id = id;
    this.label = id;
  }

  isConfigured() {
    return false;
  }

  modelName() {
    return null;
  }

  configurationError() {
    return `The AI provider "${this.id}" is not available. Set AI_PROVIDER=groq or remove it.`;
  }

  complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    void request;
    return Promise.resolve(apiFailure(503, this.configurationError(), "UNCONFIGURED"));
  }
}

export function getAiProvider(): AiProvider {
  const selected = process.env.AI_PROVIDER?.trim().toLowerCase() || "groq";
  if (selected === "groq") return groqProvider;
  return new UnsupportedProvider(selected);
}

export type { AiCompletionRequest, AiCompletionResult, AiProvider, AiResponseSchema } from "@/lib/ai/types";
