import { z } from "zod";
import { GENRES, LANGUAGES, MOODS, TEMPOS, VOCAL_STYLES } from "@/lib/options";

function enumField(values: readonly [string, ...string[]], message: string) {
  return z.enum(values as [string, ...string[]], {
    errorMap: () => ({ message }),
  });
}

export const lyricSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(3, "Topic must be at least 3 characters.")
    .max(200, "Topic must be 200 characters or fewer."),
  genre: enumField(GENRES, "Choose a genre."),
  mood: enumField(MOODS, "Choose a mood."),
  language: enumField(LANGUAGES, "Choose a language."),
});

export const musicPromptSchema = z.object({
  idea: z
    .string()
    .trim()
    .min(10, "Idea must be at least 10 characters.")
    .max(1000, "Idea must be 1000 characters or fewer."),
  genre: enumField(GENRES, "Choose a genre."),
  mood: enumField(MOODS, "Choose a mood."),
  instruments: z
    .string()
    .trim()
    .min(2, "Name at least one instrument.")
    .max(200, "Instruments must be 200 characters or fewer."),
  vocalStyle: enumField(VOCAL_STYLES, "Choose a vocal style."),
  tempo: enumField(TEMPOS, "Choose a tempo."),
});

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z
  .object({
    displayName: z.string().trim().max(80, "Keep the name under 80 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const displayNameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter a display name.")
    .max(80, "Keep the name under 80 characters."),
});

export function zodFieldErrors(error: z.ZodError) {
  const result: Record<string, string> = {};

  for (const [key, messages] of Object.entries(error.flatten().fieldErrors)) {
    if (messages && messages[0]) result[key] = messages[0];
  }

  return result;
}

export function zodFieldErrorLists(error: z.ZodError) {
  const result: Record<string, string[]> = {};

  for (const [key, messages] of Object.entries(error.flatten().fieldErrors)) {
    if (messages && messages.length > 0) result[key] = messages;
  }

  return result;
}

export function focusFirstField(errors: Record<string, string>) {
  const first = Object.keys(errors)[0];
  if (!first) return;
  document.getElementById(first)?.focus();
}
