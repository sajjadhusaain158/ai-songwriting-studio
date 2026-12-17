import assert from "node:assert/strict";
import test from "node:test";
import { missingSupabaseEnv, readSupabaseEnv } from "../src/lib/env";

const NAMES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;

function withSupabaseEnv(values: Record<(typeof NAMES)[number], string | undefined>, run: () => void) {
  const previous = new Map(NAMES.map((name) => [name, process.env[name]]));
  for (const name of NAMES) {
    const value = values[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    run();
  } finally {
    for (const name of NAMES) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

test("quote-only Supabase values are missing for both the reader and the settings list", () => {
  withSupabaseEnv(
    {
      NEXT_PUBLIC_SUPABASE_URL: '"',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "'",
    },
    () => {
      assert.equal(readSupabaseEnv().status, "missing");
      assert.deepEqual(missingSupabaseEnv(), [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      ]);
    },
  );
});

test("a real URL with a quote-only key is not reported as a present key", () => {
  withSupabaseEnv(
    {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '"',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined,
    },
    () => {
      assert.equal(readSupabaseEnv().status, "invalid");
      assert.deepEqual(missingSupabaseEnv(), [
        "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      ]);
    },
  );
});
