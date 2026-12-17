"use client";

import { useState, type FormEvent } from "react";
import { OutputPanel } from "@/components/generators/OutputPanel";
import { useGenerationRequest } from "@/components/generators/useGenerationRequest";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { generationCost } from "@/lib/credits";
import { GENRES, MOODS, TEMPOS, VOCAL_STYLES } from "@/lib/options";
import { focusFirstField, musicPromptSchema, zodFieldErrors } from "@/lib/validations";

const initial = {
  idea: "",
  genre: "",
  mood: "",
  instruments: "",
  vocalStyle: "",
  tempo: "",
};

export function MusicPromptGenerator() {
  const [values, setValues] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const request = useGenerationRequest();

  function setField<K extends keyof typeof initial>(key: K, value: (typeof initial)[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = musicPromptSchema.safeParse(values);

    if (!parsed.success) {
      const errors = zodFieldErrors(parsed.error);
      setFieldErrors(errors);
      setValidationMessage("Check the highlighted fields and try again.");
      request.clearRequestError();
      focusFirstField(errors);
      return;
    }

    setFieldErrors({});
    setValidationMessage(null);
    const result = await request.submit("/api/music-prompts", parsed.data);

    if (!result.ok && Object.keys(result.fieldErrors).length > 0) {
      setFieldErrors(result.fieldErrors);
      setValidationMessage(result.error);
      focusFirstField(result.fieldErrors);
    }
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <Card>
        <form noValidate onSubmit={onSubmit} className="space-y-5">
          {validationMessage ? <Alert tone="error">{validationMessage}</Alert> : null}
          <TextAreaField
            id="idea"
            label="Idea"
            hint="10 to 1000 characters. Describe the scene, story, or feeling."
            error={fieldErrors.idea}
            value={values.idea}
            maxLength={1000}
            required
            rows={5}
            onChange={(event) => setField("idea", event.target.value)}
          />
          <SelectField
            id="genre"
            label="Genre"
            placeholder="Select a genre"
            options={GENRES}
            error={fieldErrors.genre}
            value={values.genre}
            required
            onChange={(event) => setField("genre", event.target.value)}
          />
          <SelectField
            id="mood"
            label="Mood"
            placeholder="Select a mood"
            options={MOODS}
            error={fieldErrors.mood}
            value={values.mood}
            required
            onChange={(event) => setField("mood", event.target.value)}
          />
          <TextField
            id="instruments"
            label="Instruments"
            hint="2 to 200 characters. For example, piano, sub bass, and brush drums."
            error={fieldErrors.instruments}
            value={values.instruments}
            maxLength={200}
            required
            autoComplete="off"
            onChange={(event) => setField("instruments", event.target.value)}
          />
          <SelectField
            id="vocalStyle"
            label="Vocal style"
            placeholder="Select a vocal style"
            options={VOCAL_STYLES}
            error={fieldErrors.vocalStyle}
            value={values.vocalStyle}
            required
            onChange={(event) => setField("vocalStyle", event.target.value)}
          />
          <SelectField
            id="tempo"
            label="Tempo"
            placeholder="Select a tempo"
            options={TEMPOS}
            error={fieldErrors.tempo}
            value={values.tempo}
            required
            onChange={(event) => setField("tempo", event.target.value)}
          />
          <div className="space-y-2">
            <Button type="submit" loading={request.loading}>
              {request.loading ? "Generating prompt" : "Generate prompt"}
            </Button>
            <p className="text-sm leading-6 text-muted">
              Uses {generationCost("music_prompt")} credits after the prompt is saved. A failed request is refunded. This creates text, not audio.
            </p>
          </div>
        </form>
      </Card>
      <div className="lg:sticky lg:top-6">
        <OutputPanel
          title="Music prompt"
          emptyTitle="No prompt yet"
          emptyBody="A successful Groq response will show up here. This panel does not contain a sample prompt."
          loadingLabel="Generating music prompt."
          loading={request.loading}
          output={request.output}
          warning={request.warning}
          error={request.error}
        />
      </div>
    </div>
  );
}
