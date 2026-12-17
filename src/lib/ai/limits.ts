export const MAX_REQUEST_BYTES = 16_384;
export const MAX_PROMPT_CHARS = 6_000;
export const MAX_OUTPUT_CHARS = 12_000;
export const AI_TIMEOUT_MS = 45_000;
export const CLIENT_TIMEOUT_MS = 50_000;

/**
 * Production chat model on Groq's free plan.
 * Llama 3.3 70B is enterprise-only as of December 2026.
 * Confirmed on https://console.groq.com/docs/models and /docs/rate-limits.
 */
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
