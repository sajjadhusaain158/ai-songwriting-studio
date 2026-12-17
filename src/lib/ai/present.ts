import { z } from "zod";
import { MAX_OUTPUT_CHARS } from "@/lib/ai/limits";
import { containsProviderSecret } from "@/lib/ai/redact";
import type { AiResponseSchema } from "@/lib/ai/types";

const section = z.string().trim().min(1).max(2_500);

const lyricOutputSchema = z.object({
  verse1: section,
  chorus: section,
  verse2: section,
  bridge: section,
});

const musicOutputSchema = z.object({
  overview: section,
  instrumentation: section,
  arrangement: section,
  productionStyle: section,
  vocalCharacteristics: section,
  tempoAndGroove: section,
});

const stringSchema = { type: "string" };

export const lyricResponseSchema: AiResponseSchema = {
  name: "song_lyrics",
  description: "Original song lyrics split into verse 1, chorus, verse 2, and bridge.",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      verse1: stringSchema,
      chorus: stringSchema,
      verse2: stringSchema,
      bridge: stringSchema,
    },
    required: ["verse1", "chorus", "verse2", "bridge"],
  },
};

export const musicResponseSchema: AiResponseSchema = {
  name: "music_generation_prompt",
  description: "A professional music-generation prompt covering arrangement, production, and vocals.",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      overview: stringSchema,
      instrumentation: stringSchema,
      arrangement: stringSchema,
      productionStyle: stringSchema,
      vocalCharacteristics: stringSchema,
      tempoAndGroove: stringSchema,
    },
    required: [
      "overview",
      "instrumentation",
      "arrangement",
      "productionStyle",
      "vocalCharacteristics",
      "tempoAndGroove",
    ],
  },
};

function stripFences(raw: string) {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced?.[1] ?? raw).trim();
}

function tidy(value: string) {
  return value.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function present(blocks: Array<[string, string]>) {
  const text = blocks.map(([heading, body]) => `${heading}\n${tidy(body)}`).join("\n\n");
  if (containsProviderSecret(text)) {
    return { ok: false as const, error: "The model response was discarded." };
  }

  if (text.length > MAX_OUTPUT_CHARS) {
    return {
      ok: false as const,
      error: "The model returned more text than this studio can show. Try a narrower brief.",
    };
  }

  return { ok: true as const, text };
}

function parseModelJson(raw: string) {
  try {
    return { ok: true as const, value: JSON.parse(stripFences(raw)) as unknown };
  } catch {
    return {
      ok: false as const,
      error: "The model returned text that was not valid structured output. Try again.",
    };
  }
}

export function presentLyrics(raw: string) {
  const parsed = parseModelJson(raw);
  if (!parsed.ok) return parsed;

  const result = lyricOutputSchema.safeParse(parsed.value);
  if (!result.success) {
    return {
      ok: false as const,
      error: "The model left a lyric section empty or too long. Try again.",
    };
  }

  return present([
    ["Verse 1", result.data.verse1],
    ["Chorus", result.data.chorus],
    ["Verse 2", result.data.verse2],
    ["Bridge", result.data.bridge],
  ]);
}

export function presentMusicPrompt(raw: string) {
  const parsed = parseModelJson(raw);
  if (!parsed.ok) return parsed;

  const result = musicOutputSchema.safeParse(parsed.value);
  if (!result.success) {
    return {
      ok: false as const,
      error: "The model left part of the music prompt empty or too long. Try again.",
    };
  }

  return present([
    ["Overview", result.data.overview],
    ["Instrumentation", result.data.instrumentation],
    ["Arrangement", result.data.arrangement],
    ["Production style", result.data.productionStyle],
    ["Vocal characteristics", result.data.vocalCharacteristics],
    ["Tempo and groove", result.data.tempoAndGroove],
  ]);
}
