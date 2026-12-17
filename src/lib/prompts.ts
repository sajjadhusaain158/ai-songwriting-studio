import "server-only";
import type { LyricInput, MusicPromptInput } from "@/types/studio";

export const LYRIC_INSTRUCTIONS = [
  "You write original song lyrics for MelodyAI.",
  "Do not copy or closely paraphrase existing songs, and do not name real artists as the author.",
  "Return JSON with verse1, chorus, verse2, and bridge.",
  "Each value is the lyric text for that section only, with line breaks between lyric lines.",
  "Do not include the section heading inside the value.",
  "Verse 1 sets the scene. The chorus is the memorable hook. Verse 2 moves the story forward. The bridge changes the angle before the song would return to the chorus.",
  "Write every line in the requested language.",
].join(" ");

export const MUSIC_INSTRUCTIONS = [
  "You write professional text prompts for a music-generation model.",
  "Do not claim that audio, a recording, or a finished track already exists.",
  "Return JSON with overview, instrumentation, arrangement, productionStyle, vocalCharacteristics, and tempoAndGroove.",
  "Be specific about the ensemble, how the arrangement enters and builds, the production style, and how the vocal should sound.",
  "Use only the instruments, vocal style, tempo, genre, and mood in the brief. You may describe playing technique and mix space, but do not replace the requested ensemble.",
].join(" ");

export function lyricUserPrompt(input: LyricInput) {
  return [
    `Topic: ${input.topic}`,
    `Genre: ${input.genre}`,
    `Mood: ${input.mood}`,
    `Language: ${input.language}`,
  ].join("\n");
}

export function musicUserPrompt(input: MusicPromptInput) {
  return [
    `Idea: ${input.idea}`,
    `Genre: ${input.genre}`,
    `Mood: ${input.mood}`,
    `Instruments: ${input.instruments}`,
    `Vocal style: ${input.vocalStyle}`,
    `Tempo: ${input.tempo}`,
  ].join("\n");
}
