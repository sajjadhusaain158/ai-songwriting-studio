import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { presentLyrics } from "../src/lib/ai/present";
import { postGeneration } from "../src/lib/client/post-generation";
import { parseGenerationRows } from "../src/lib/generations";

const root = path.resolve(import.meta.dirname, "..");
const secret = "gsk_testsecretvalue1234567890";

async function clientSources() {
  const files: string[] = [];

  async function walk(directory: string) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) files.push(fullPath);
    }
  }

  await walk(path.join(root, "src"));
  const clientFiles: string[] = [];
  for (const file of files) {
    const source = await readFile(file, "utf8");
    if (source.includes('"use client"') || source.includes("'use client'")) clientFiles.push(source);
  }
  return clientFiles;
}

test("client components never read the provider key", async () => {
  const sources = await clientSources();
  assert.ok(sources.length > 0);
  for (const source of sources) {
    assert.equal(source.includes("GROQ_API_KEY"), false);
    assert.equal(source.includes("gsk_"), false);
  }
});

test("browser generation responses drop an echoed API key", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: `rejected ${secret}`, code: "UPSTREAM" }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });

  try {
    const failed = await postGeneration("http://studio.local/api/lyrics", {}, crypto.randomUUID());
    assert.equal(failed.ok, false);
    assert.equal(JSON.stringify(failed).includes(secret), false);
    assert.equal(JSON.stringify(failed).includes("gsk_"), false);
  } finally {
    globalThis.fetch = original;
  }

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ output: `Verse 1\n${secret}`, persisted: true, balance: 5 }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  try {
    const succeeded = await postGeneration("http://studio.local/api/lyrics", {}, crypto.randomUUID());
    assert.equal(succeeded.ok, false);
    assert.equal(JSON.stringify(succeeded).includes(secret), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("history rows hide a provider key before the page renders them", () => {
  const parsed = parseGenerationRows([
    {
      id: "8d8c6e4a-6c8e-4c1a-9d2e-1b3c5d7e9f01",
      type: "lyrics",
      input: { topic: "midnight train", genre: "Jazz", mood: "Dreamy", language: "English" },
      output: `Verse 1\n${secret}`,
      created_at: "2026-12-17T12:00:00.000Z",
    },
  ]);

  assert.ok(parsed.records);
  assert.equal(parsed.records[0]?.output.includes(secret), false);
  assert.equal(parsed.records[0]?.output.includes("gsk_"), false);
});

test("structured lyrics that contain a provider key are rejected", () => {
  const presented = presentLyrics(
    JSON.stringify({
      verse1: secret,
      chorus: "Hold the line",
      verse2: "The station closes",
      bridge: "Leave the light on",
    }),
  );

  assert.equal(presented.ok, false);
  assert.equal(JSON.stringify(presented).includes(secret), false);
});

test("Groq error and completion bodies never return the API key", async () => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = secret;
  const originalFetch = globalThis.fetch;
  const originalError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args.map((value) => String(value)).join(" "));
  };

  const { groqProvider } = await import("../src/lib/ai/groq-provider");

  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: `invalid ${secret}` } }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });

    const failed = await groqProvider.complete({
      instructions: "Write original lyrics.",
      input: "A night train.",
      maxOutputTokens: 100,
    });
    assert.equal(failed.ok, false);
    assert.equal(JSON.stringify(failed).includes(secret), false);
    assert.equal(JSON.stringify(failed).toLowerCase().includes("gsk_"), false);
    assert.equal(logged.join("\n").includes(secret), false);

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          id: "chatcmpl-test",
          object: "chat.completion",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: `{"verse1":"${secret}"}` },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );

    const completed = await groqProvider.complete({
      instructions: "Write original lyrics.",
      input: "A night train.",
      maxOutputTokens: 100,
    });
    assert.equal(completed.ok, false);
    assert.equal(JSON.stringify(completed).includes(secret), false);
  } finally {
    globalThis.fetch = originalFetch;
    console.error = originalError;
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});
