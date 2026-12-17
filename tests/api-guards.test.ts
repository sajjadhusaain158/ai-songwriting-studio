import assert from "node:assert/strict";
import { mock, test } from "node:test";

mock.module("next/server", {
  namedExports: {
    connection: async () => undefined,
  },
});

mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      getAll: () => [],
      set: () => undefined,
    }),
  },
});

mock.module("@/lib/supabase/server", {
  namedExports: {
    createClient: async () => ({
      auth: {
        getUser: async () => ({ data: { user: null }, error: null }),
      },
    }),
  },
});

const lyricBody = {
  topic: "A night train home",
  genre: "Jazz",
  mood: "Dreamy",
  language: "English",
};

const musicBody = {
  idea: "Rain on a windshield at midnight",
  genre: "Jazz",
  mood: "Dreamy",
  instruments: "piano and upright bass",
  vocalStyle: "Female lead",
  tempo: "Slow, 60 to 80 BPM",
};

const idempotencyKey = "11111111-1111-4111-8111-111111111111";

function post(url: string, body: unknown, key?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  if (key) headers.set("idempotency-key", key);
  return new Request(url, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function handlers() {
  const lyrics = await import("../src/app/api/lyrics/route");
  const music = await import("../src/app/api/music-prompts/route");
  return { lyrics: lyrics.POST, music: music.POST };
}

test("unauthenticated callers cannot generate lyrics or music prompts", async () => {
  const { lyrics, music } = await handlers();
  const original = globalThis.fetch;
  let fetches = 0;
  globalThis.fetch = async () => {
    fetches += 1;
    throw new Error("The model was called.");
  };

  try {
    const lyricResponse = await lyrics(post("http://localhost/api/lyrics", lyricBody, idempotencyKey));
    const musicResponse = await music(post("http://localhost/api/music-prompts", musicBody, idempotencyKey));
    assert.equal(lyricResponse.status, 401);
    assert.equal(musicResponse.status, 401);

    const lyricText = await lyricResponse.text();
    const musicText = await musicResponse.text();
    assert.match(lyricText, /UNAUTHENTICATED/);
    assert.match(musicText, /UNAUTHENTICATED/);
    assert.equal(lyricText.includes("gsk_"), false);
    assert.equal(musicText.includes("gsk_"), false);
    assert.equal(fetches, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("invalid generation inputs are rejected before a model call", async () => {
  const { lyrics, music } = await handlers();

  const short = await lyrics(post("http://localhost/api/lyrics", { ...lyricBody, topic: "ab" }, idempotencyKey));
  assert.equal(short.status, 422);
  const shortBody = (await short.json()) as { code: string; fieldErrors: { topic?: string[] } };
  assert.equal(shortBody.code, "VALIDATION");
  assert.ok(shortBody.fieldErrors.topic && shortBody.fieldErrors.topic.length > 0);

  const genre = await lyrics(
    post("http://localhost/api/lyrics", { ...lyricBody, genre: "Not a genre" }, idempotencyKey),
  );
  assert.equal(genre.status, 422);

  const idea = await music(
    post("http://localhost/api/music-prompts", { ...musicBody, idea: "too short" }, idempotencyKey),
  );
  assert.equal(idea.status, 422);
  const ideaBody = (await idea.json()) as { fieldErrors: { idea?: string[] } };
  assert.ok(ideaBody.fieldErrors.idea && ideaBody.fieldErrors.idea.length > 0);

  const broken = await lyrics(post("http://localhost/api/lyrics", "{"));
  assert.equal(broken.status, 400);

  const missingKey = await music(post("http://localhost/api/music-prompts", musicBody));
  assert.equal(missingKey.status, 400);
  const missingBody = (await missingKey.json()) as { code: string };
  assert.equal(missingBody.code, "BAD_REQUEST");

  const huge = await lyrics(
    post("http://localhost/api/lyrics", { ...lyricBody, topic: "a".repeat(20_000) }, idempotencyKey),
  );
  assert.equal(huge.status, 413);
});
