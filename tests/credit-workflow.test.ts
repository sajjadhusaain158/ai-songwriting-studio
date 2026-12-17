import assert from "node:assert/strict";
import test from "node:test";
import { GENERATION_COSTS } from "../src/lib/credits";
import { generateWithCredits, type CreditGateway, type ModelResult } from "../src/lib/credits/workflow";
import type { GenerationType } from "../src/types/studio";

type Hold = {
  id: string;
  key: string;
  type: GenerationType;
  amount: number;
  status: "reserved" | "finalized" | "released";
  output?: string;
  generationId?: string;
};

function createMemoryGateway(start: number) {
  let balance = start;
  const reservations = new Map<string, Hold>();
  const debits: Array<{ amount: number; generationId: string }> = [];
  let chain = Promise.resolve();
  let sequence = 0;

  const exclusive = <T>(task: () => T | Promise<T>) => {
    const run = chain.then(task, task);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const gateway: CreditGateway = {
    reserve: ({ type, idempotencyKey }) =>
      exclusive(() => {
        const existing = [...reservations.values()].find((row) => row.key === idempotencyKey);
        if (existing?.status === "finalized" && existing.output && existing.generationId) {
          return {
            outcome: "replay_success" as const,
            reservationId: existing.id,
            amount: existing.amount,
            balance,
            generationId: existing.generationId,
            output: existing.output,
          };
        }
        if (existing?.status === "reserved") {
          return { outcome: "in_progress" as const, reservationId: existing.id };
        }
        if (existing?.status === "released") {
          return { outcome: "replay_failure" as const, balance, errorCode: "RELEASED" };
        }

        const amount = GENERATION_COSTS[type];
        if (balance < amount) return { outcome: "insufficient" as const };

        balance -= amount;
        const id = `res-${++sequence}`;
        reservations.set(id, { id, key: idempotencyKey, type, amount, status: "reserved" });
        return { outcome: "created" as const, reservationId: id, amount, balance };
      }),
    finalize: ({ reservationId, output }) =>
      exclusive(() => {
        const row = reservations.get(reservationId);
        if (!row || row.status !== "reserved") return { ok: false as const, message: "Reservation is closed." };
        if (row.generationId && row.output) {
          return { ok: true as const, generationId: row.generationId, balance, output: row.output };
        }
        const generationId = `gen-${++sequence}`;
        row.status = "finalized";
        row.output = output;
        row.generationId = generationId;
        debits.push({ amount: row.amount, generationId });
        return { ok: true as const, generationId, balance, output };
      }),
    release: ({ reservationId }) =>
      exclusive(() => {
        const row = reservations.get(reservationId);
        if (!row) return { ok: false as const, message: "Reservation not found." };
        if (row.status === "finalized") return { ok: true as const, balance, status: "already_finalized" as const };
        if (row.status === "released") return { ok: true as const, balance, status: "already_released" as const };
        balance += row.amount;
        row.status = "released";
        return { ok: true as const, balance, status: "released" as const };
      }),
  };

  return {
    gateway,
    debits,
    balance: () => balance,
    holds: () => [...reservations.values()],
  };
}

const present = () => ({ ok: true as const, text: "Verse 1\nA real line from the model." });

test("insufficient credits do not call the model or change the balance", async () => {
  const store = createMemoryGateway(4);
  let calls = 0;
  const result = await generateWithCredits({
    type: "lyrics",
    payload: { topic: "midnight train" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present,
    complete: async () => {
      calls += 1;
      return { ok: true, output: "{}" };
    },
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 402);
    assert.equal(result.code, "INSUFFICIENT_CREDITS");
  }
  assert.equal(calls, 0);
  assert.equal(store.balance(), 4);
  assert.equal(store.debits.length, 0);
});

test("a failed model call refunds the hold and records no debit", async () => {
  const store = createMemoryGateway(10);
  let calls = 0;
  const result = await generateWithCredits({
    type: "music_prompt",
    payload: { idea: "rain on the windshield" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present,
    complete: async (): Promise<ModelResult> => {
      calls += 1;
      return { ok: false, status: 502, error: "The model failed.", code: "UPSTREAM" };
    },
  });

  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 502);
  assert.equal(calls, 1);
  assert.equal(store.balance(), 10);
  assert.equal(store.debits.length, 0);
  assert.equal(store.holds()[0]?.status, "released");
});

test("a successful lyric generation saves the text and debits 5 credits", async () => {
  const store = createMemoryGateway(10);
  const result = await generateWithCredits({
    type: "lyrics",
    payload: { topic: "midnight train" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present,
    complete: async () => ({ ok: true, output: "{\"verse1\":\"line\"}" }),
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.body.output, "Verse 1\nA real line from the model.");
    assert.equal(result.body.persisted, true);
    assert.equal(result.body.balance, 5);
  }
  assert.equal(store.balance(), 5);
  assert.deepEqual(
    store.debits.map((debit) => debit.amount),
    [GENERATION_COSTS.lyrics],
  );
});

test("a successful music prompt debits 2 credits", async () => {
  const store = createMemoryGateway(10);
  const result = await generateWithCredits({
    type: "music_prompt",
    payload: { idea: "rain on the windshield" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present,
    complete: async () => ({ ok: true, output: "{}" }),
  });

  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.body.balance, 8);
  assert.deepEqual(
    store.debits.map((debit) => debit.amount),
    [GENERATION_COSTS.music_prompt],
  );
});

test("the same idempotency key does not call the model twice", async () => {
  const store = createMemoryGateway(10);
  let calls = 0;
  const idempotencyKey = crypto.randomUUID();
  const input = {
    type: "lyrics" as const,
    payload: { topic: "midnight train" },
    idempotencyKey,
    gateway: store.gateway,
    present,
    complete: async () => {
      calls += 1;
      return { ok: true as const, output: "{}" };
    },
  };

  const first = await generateWithCredits(input);
  const second = await generateWithCredits(input);

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok && second.ok) assert.equal(second.body.id, first.body.id);
  assert.equal(calls, 1);
  assert.equal(store.balance(), 5);
  assert.equal(store.debits.length, 1);
});

test("concurrent requests cannot spend the same credits", async () => {
  const store = createMemoryGateway(GENERATION_COSTS.lyrics);
  let calls = 0;
  const attempt = (idempotencyKey: string) =>
    generateWithCredits({
      type: "lyrics",
      payload: { topic: "midnight train" },
      idempotencyKey,
      gateway: store.gateway,
      present,
      complete: async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { ok: true, output: "{}" };
      },
    });

  const [first, second] = await Promise.all([attempt(crypto.randomUUID()), attempt(crypto.randomUUID())]);
  const outcomes = [first, second];
  const saved = outcomes.filter((result) => result.ok);
  const rejected = outcomes.filter((result) => !result.ok);

  assert.equal(saved.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0]?.ok, false);
  if (!rejected[0]?.ok) assert.equal(rejected[0].status, 402);
  assert.equal(calls, 1);
  assert.equal(store.balance(), 0);
  assert.equal(store.debits.length, 1);
});

test("a model response that contains an API key is discarded and does not charge", async () => {
  const store = createMemoryGateway(10);
  const secret = "gsk_workflowsecret1234567890";
  const result = await generateWithCredits({
    type: "lyrics",
    payload: { topic: "midnight train" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present: (raw) => ({ ok: true, text: raw }),
    complete: async () => ({ ok: true, output: `Verse 1\n${secret}` }),
  });

  assert.equal(result.ok, false);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(store.balance(), 10);
  assert.equal(store.debits.length, 0);
  assert.equal(store.holds()[0]?.status, "released");
});

test("a failed model error that echoes an API key is hidden and does not charge", async () => {
  const store = createMemoryGateway(10);
  const secret = "gsk_errorkey1234567890abcd";
  const result = await generateWithCredits({
    type: "music_prompt",
    payload: { idea: "rain on the windshield" },
    idempotencyKey: crypto.randomUUID(),
    gateway: store.gateway,
    present,
    complete: async () => ({ ok: false, status: 502, error: `rejected ${secret}`, code: "UPSTREAM" }),
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 502);
    assert.equal(result.error.includes(secret), false);
  }
  assert.equal(JSON.stringify(result).includes("gsk_"), false);
  assert.equal(store.balance(), 10);
  assert.equal(store.debits.length, 0);
});
