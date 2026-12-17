import { z } from "zod";
import { hiddenSecretText } from "@/lib/ai/redact";
import { lyricSchema, musicPromptSchema } from "@/lib/validations";
import type { GenerationRecord, GenerationType } from "@/types/studio";

const rowSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["lyrics", "music_prompt"]),
  input: z.unknown(),
  output: z.string(),
  created_at: z.string(),
});

export const HISTORY_PAGE_SIZE = 8;

const PAGE_PARAMS = {
  lyrics: "lyricsPage",
  music_prompt: "musicPage",
} as const;

export function parseHistoryPage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d{0,4}$/.test(raw)) return 1;
  return Number(raw);
}

export function historyOffset(page: number, pageSize: number) {
  const safePage = page < 1 ? 1 : page;
  const from = (safePage - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function historyPageHref(
  current: Record<string, string | string[] | undefined>,
  type: GenerationType,
  page: number,
) {
  const params = new URLSearchParams();

  for (const key of Object.values(PAGE_PARAMS)) {
    const value = current[key];
    const text = Array.isArray(value) ? value[0] : value;
    if (text && text !== "1") params.set(key, text);
  }

  const key = PAGE_PARAMS[type];
  if (page > 1) params.set(key, String(page));
  else params.delete(key);

  const query = params.toString();
  return query ? `/history?${query}` : "/history";
}

export function parseHistoryFilter(value: string | string[] | undefined): "all" | GenerationType {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "lyrics" || raw === "music_prompt") return raw;
  return "all";
}

export function generationTypeLabel(type: GenerationType) {
  return type === "lyrics" ? "Lyrics" : "Music prompt";
}

export function inputRows(type: GenerationType, input: unknown) {
  if (type === "lyrics") {
    const parsed = lyricSchema.safeParse(input);
    if (!parsed.success) return [];
    return [
      { label: "Topic", value: parsed.data.topic },
      { label: "Genre", value: parsed.data.genre },
      { label: "Mood", value: parsed.data.mood },
      { label: "Language", value: parsed.data.language },
    ];
  }

  const parsed = musicPromptSchema.safeParse(input);
  if (!parsed.success) return [];

  return [
    { label: "Idea", value: parsed.data.idea },
    { label: "Genre", value: parsed.data.genre },
    { label: "Mood", value: parsed.data.mood },
    { label: "Instruments", value: parsed.data.instruments },
    { label: "Vocal style", value: parsed.data.vocalStyle },
    { label: "Tempo", value: parsed.data.tempo },
  ];
}

export function inputSummary(type: GenerationType, input: unknown) {
  return inputRows(type, input)[0]?.value ?? "Saved input could not be read";
}

export function parseGenerationRows(data: unknown) {
  const rows = z.array(z.unknown()).safeParse(data);
  if (!rows.success) return { records: null, skipped: 0 };

  const records: GenerationRecord[] = [];
  let skipped = 0;

  for (const row of rows.data) {
    const parsed = rowSchema.safeParse(row);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }

    records.push({
      id: parsed.data.id,
      type: parsed.data.type,
      input: parsed.data.input,
      output: hiddenSecretText(parsed.data.output),
      createdAt: parsed.data.created_at,
    });
  }

  return { records, skipped };
}
