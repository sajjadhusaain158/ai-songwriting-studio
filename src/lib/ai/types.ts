export type AiResponseSchema = {
  name: string;
  description: string;
  schema: Record<string, unknown>;
};

export type AiCompletionRequest = {
  instructions: string;
  input: string;
  maxOutputTokens: number;
  responseSchema?: AiResponseSchema;
};

export type AiFailureBody = {
  error: string;
  code: string;
  fieldErrors?: Record<string, string[]>;
};

export type AiCompletionResult =
  | { ok: true; output: string; provider: string; model: string }
  | { ok: false; status: number; body: AiFailureBody };

/** Swap this implementation to move generation off Groq. */
export interface AiProvider {
  readonly id: string;
  readonly label: string;
  isConfigured(): boolean;
  modelName(): string | null;
  configurationError(): string;
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}
