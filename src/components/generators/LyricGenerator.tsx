"use client";

import { useState, type FormEvent } from "react";
import { OutputPanel } from "@/components/generators/OutputPanel";
import { useGenerationRequest } from "@/components/generators/useGenerationRequest";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SelectField, TextField } from "@/components/ui/Field";
import { generationCost } from "@/lib/credits";
import { GENRES, LANGUAGES, MOODS } from "@/lib/options";
import { focusFirstField, lyricSchema, zodFieldErrors } from "@/lib/validations";

const initial = { topic: "", genre: "", mood: "", language: "" };

export function LyricGenerator() {
  const [values, setValues] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const request = useGenerationRequest();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = lyricSchema.safeParse(values);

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
    const result = await request.submit("/api/lyrics", parsed.data);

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
          <TextField
            id="topic"
            label="Topic"
            hint="3 to 200 characters. A title, scene, or feeling."
            error={fieldErrors.topic}
            value={values.topic}
            maxLength={200}
            required
            autoComplete="off"
            onChange={(event) => setValues((current) => ({ ...current, topic: event.target.value }))}
          />
          <SelectField
            id="genre"
            label="Genre"
            placeholder="Select a genre"
            options={GENRES}
            error={fieldErrors.genre}
            value={values.genre}
            required
            onChange={(event) => setValues((current) => ({ ...current, genre: event.target.value }))}
          />
          <SelectField
            id="mood"
            label="Mood"
            placeholder="Select a mood"
            options={MOODS}
            error={fieldErrors.mood}
            value={values.mood}
            required
            onChange={(event) => setValues((current) => ({ ...current, mood: event.target.value }))}
          />
          <SelectField
            id="language"
            label="Language"
            placeholder="Select a language"
            options={LANGUAGES}
            error={fieldErrors.language}
            value={values.language}
            required
            onChange={(event) => setValues((current) => ({ ...current, language: event.target.value }))}
          />
          <div className="space-y-2">
            <Button type="submit" loading={request.loading}>
              {request.loading ? "Generating lyrics" : "Generate lyrics"}
            </Button>
            <p className="text-sm leading-6 text-muted">
              Uses {generationCost("lyrics")} credits after the lyrics are saved. A failed request is refunded.
            </p>
          </div>
        </form>
      </Card>
      <div className="lg:sticky lg:top-6">
        <OutputPanel
          title="Lyrics"
          emptyTitle="No lyrics yet"
          emptyBody="A successful Groq response will show up here. This panel does not contain sample lyrics."
          loadingLabel="Generating lyrics."
          loading={request.loading}
          output={request.output}
          warning={request.warning}
          error={request.error}
        />
      </div>
    </div>
  );
}
