import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { GENERATION_COSTS, SIGNUP_CREDITS } from "../src/lib/credits";

const root = path.resolve(import.meta.dirname, "..");
let databaseDir = "";
let embedded: EmbeddedPostgres | undefined;
let pool: pg.Pool | undefined;

before(async () => {
  databaseDir = await mkdtemp(path.join(tmpdir(), "melodyai-pg-"));
  const port = 45000 + (process.pid % 1000);
  embedded = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: true,
    onLog: () => undefined,
  });
  await embedded.initialise();
  await embedded.start();
  await embedded.createDatabase("melodyai_test");

  pool = new pg.Pool({
    connectionString: `postgresql://postgres:postgres@127.0.0.1:${port}/melodyai_test`,
    max: 8,
  });

  await pool.query(`
    do $$ begin
      create role anon nologin;
    exception when duplicate_object then null;
    end $$;
    do $$ begin
      create role authenticated nologin;
    exception when duplicate_object then null;
    end $$;
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key,
      raw_user_meta_data jsonb
    );
    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $fn$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $fn$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);

  const init = await readFile(path.join(root, "supabase/migrations/20261217000000_init.sql"), "utf8");
  const credits = await readFile(path.join(root, "supabase/migrations/20261217171000_credit_reservations.sql"), "utf8");
  await pool.query(init);
  await pool.query(credits);
}, { timeout: 180_000 });

after(async () => {
  await pool?.end();
  await embedded?.stop();
  if (databaseDir) await rm(databaseDir, { recursive: true, force: true });
});

function database() {
  if (!pool) throw new Error("Postgres is not running.");
  return pool;
}

async function createUser() {
  const userId = crypto.randomUUID();
  await database().query("insert into auth.users (id, raw_user_meta_data) values ($1, '{}'::jsonb)", [userId]);
  return userId;
}

async function balanceOf(userId: string) {
  const result = await database().query<{ balance: number }>(
    "select balance from credit_balances where user_id = $1",
    [userId],
  );
  return result.rows[0]?.balance;
}

async function asRole<T>(
  role: "anon" | "authenticated",
  userId: string | null,
  run: (client: pg.PoolClient) => Promise<T>,
) {
  const client = await database().connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${role}`);
    if (userId) {
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    }
    const value = await run(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function withUser<T>(userId: string, run: (client: pg.PoolClient) => Promise<T>) {
  const client = await database().connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    const value = await run(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

test("a new user receives exactly 10 credits and a grant transaction", async () => {
  const userId = await createUser();
  assert.equal(await balanceOf(userId), SIGNUP_CREDITS);

  const prices = await database().query<{ generation_type: string; cost: number }>(
    "select generation_type, cost from generation_prices order by generation_type",
  );
  assert.deepEqual(prices.rows, [
    { generation_type: "lyrics", cost: GENERATION_COSTS.lyrics },
    { generation_type: "music_prompt", cost: GENERATION_COSTS.music_prompt },
  ]);

  const grant = await database().query<{ entry_type: string; amount: number; balance_after: number }>(
    "select entry_type, amount, balance_after from credit_transactions where user_id = $1",
    [userId],
  );
  assert.deepEqual(grant.rows, [{ entry_type: "grant", amount: SIGNUP_CREDITS, balance_after: SIGNUP_CREDITS }]);
});

test("credit functions do not accept a user id or a balance", async () => {
  const result = await database().query<{ proname: string; args: string }>(`
    select proname, pg_get_function_identity_arguments(oid) as args
    from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in (
        'reserve_generation_credits',
        'finalize_generation',
        'release_generation_credits'
      )
  `);
  assert.equal(result.rows.length, 3);
  for (const row of result.rows) {
    assert.equal(row.args.includes("user"), false, row.proname);
    assert.equal(row.args.includes("balance"), false, row.proname);
  }

  const removed = await database().query(
    "select 1 from pg_proc where proname = 'consume_credit_and_save_generation'",
  );
  assert.equal(removed.rowCount, 0);
});

test("successful lyric generation debits 5 credits and stores the generation", async () => {
  const userId = await createUser();
  const key = crypto.randomUUID();
  const reserved = await withUser(userId, (client) =>
    client.query(
      "select reservation_id, outcome, amount, balance from reserve_generation_credits('lyrics', $1::uuid)",
      [key],
    ),
  );
  assert.equal(reserved.rows[0].outcome, "created");
  assert.equal(reserved.rows[0].amount, GENERATION_COSTS.lyrics);
  assert.equal(reserved.rows[0].balance, SIGNUP_CREDITS - GENERATION_COSTS.lyrics);

  const output = "Verse 1\nThe train leaves\n\nChorus\nHold on";
  const saved = await withUser(userId, (client) =>
    client.query(
      "select generation_id, balance, output from finalize_generation($1::uuid, $2::jsonb, $3)",
      [reserved.rows[0].reservation_id, JSON.stringify({ topic: "midnight train" }), output],
    ),
  );
  assert.equal(saved.rows[0].output, output);
  assert.equal(saved.rows[0].balance, 5);

  const generation = await database().query(
    "select type, output from generations where id = $1 and user_id = $2",
    [saved.rows[0].generation_id, userId],
  );
  assert.equal(generation.rows[0].type, "lyrics");
  assert.equal(generation.rows[0].output, output);

  const debit = await database().query(
    "select entry_type, amount, balance_after, generation_id from credit_transactions where user_id = $1 and entry_type = 'debit'",
    [userId],
  );
  assert.deepEqual(debit.rows, [
    {
      entry_type: "debit",
      amount: GENERATION_COSTS.lyrics,
      balance_after: 5,
      generation_id: saved.rows[0].generation_id,
    },
  ]);

  const replay = await withUser(userId, (client) =>
    client.query("select outcome, balance from reserve_generation_credits('lyrics', $1::uuid)", [key]),
  );
  assert.equal(replay.rows[0].outcome, "replay_success");
  assert.equal(replay.rows[0].balance, 5);
  assert.equal(await balanceOf(userId), 5);

  const again = await withUser(userId, (client) =>
    client.query("select generation_id from finalize_generation($1::uuid, $2::jsonb, $3)", [
      reserved.rows[0].reservation_id,
      JSON.stringify({ topic: "midnight train" }),
      output,
    ]),
  );
  assert.equal(again.rows[0].generation_id, saved.rows[0].generation_id);
  const debitCount = await database().query(
    "select count(*)::int as count from credit_transactions where user_id = $1 and entry_type = 'debit'",
    [userId],
  );
  assert.equal(debitCount.rows[0].count, 1);
});

test("a failed generation refunds the hold and writes no debit", async () => {
  const userId = await createUser();
  const reserved = await withUser(userId, (client) =>
    client.query(
      "select reservation_id, balance from reserve_generation_credits('music_prompt', $1::uuid)",
      [crypto.randomUUID()],
    ),
  );
  assert.equal(reserved.rows[0].balance, SIGNUP_CREDITS - GENERATION_COSTS.music_prompt);

  const released = await withUser(userId, (client) =>
    client.query("select balance, status from release_generation_credits($1::uuid, 'UPSTREAM')", [
      reserved.rows[0].reservation_id,
    ]),
  );
  assert.equal(released.rows[0].status, "released");
  assert.equal(released.rows[0].balance, SIGNUP_CREDITS);
  assert.equal(await balanceOf(userId), SIGNUP_CREDITS);

  const rows = await database().query(
    "select count(*)::int as count from credit_transactions where user_id = $1 and entry_type = 'debit'",
    [userId],
  );
  const generations = await database().query("select count(*)::int as count from generations where user_id = $1", [
    userId,
  ]);
  assert.equal(rows.rows[0].count, 0);
  assert.equal(generations.rows[0].count, 0);

  const kept = await withUser(userId, (client) =>
    client.query("select balance, status from release_generation_credits($1::uuid, 'UPSTREAM')", [
      reserved.rows[0].reservation_id,
    ]),
  );
  assert.equal(kept.rows[0].status, "already_released");
  assert.equal(kept.rows[0].balance, SIGNUP_CREDITS);
});

test("insufficient credits leave the balance unchanged", async () => {
  const userId = await createUser();
  await database().query("update credit_balances set balance = 4 where user_id = $1", [userId]);

  await assert.rejects(
    withUser(userId, (client) =>
      client.query("select outcome from reserve_generation_credits('lyrics', $1::uuid)", [crypto.randomUUID()]),
    ),
    /Insufficient credits/,
  );

  assert.equal(await balanceOf(userId), 4);
  const reservations = await database().query(
    "select count(*)::int as count from credit_reservations where user_id = $1",
    [userId],
  );
  assert.equal(reservations.rows[0].count, 0);
});

test("releasing a finalized reservation does not refund it", async () => {
  const userId = await createUser();
  const reserved = await withUser(userId, (client) =>
    client.query("select reservation_id from reserve_generation_credits('music_prompt', $1::uuid)", [
      crypto.randomUUID(),
    ]),
  );
  await withUser(userId, (client) =>
    client.query("select generation_id from finalize_generation($1::uuid, '{\"idea\":\"rain\"}'::jsonb, 'Overview\nRain')", [
      reserved.rows[0].reservation_id,
    ]),
  );

  const released = await withUser(userId, (client) =>
    client.query("select balance, status from release_generation_credits($1::uuid, 'UPSTREAM')", [
      reserved.rows[0].reservation_id,
    ]),
  );
  assert.equal(released.rows[0].status, "already_finalized");
  assert.equal(released.rows[0].balance, SIGNUP_CREDITS - GENERATION_COSTS.music_prompt);
});

test("one user cannot finalize another user's reservation", async () => {
  const owner = await createUser();
  const stranger = await createUser();
  const reserved = await withUser(owner, (client) =>
    client.query("select reservation_id from reserve_generation_credits('lyrics', $1::uuid)", [crypto.randomUUID()]),
  );

  await assert.rejects(
    withUser(stranger, (client) =>
      client.query("select generation_id from finalize_generation($1::uuid, '{\"topic\":\"x\"}'::jsonb, 'Verse 1\nNo')", [
        reserved.rows[0].reservation_id,
      ]),
    ),
    /Reservation not found/,
  );

  assert.equal(await balanceOf(owner), SIGNUP_CREDITS - GENERATION_COSTS.lyrics);
  const status = await database().query("select status from credit_reservations where id = $1", [
    reserved.rows[0].reservation_id,
  ]);
  assert.equal(status.rows[0].status, "reserved");
});

test("authenticated clients cannot write balances or transactions", async () => {
  const client = await database().connect();
  try {
    await client.query("begin");
    await client.query("set local role authenticated");
    await assert.rejects(client.query("update credit_balances set balance = 999"), /permission denied/i);
  } finally {
    await client.query("rollback");
    client.release();
  }
});

test("concurrent reservations cannot spend the same credits", async () => {
  const userId = await createUser();
  await database().query("update credit_balances set balance = $1 where user_id = $2", [
    GENERATION_COSTS.lyrics,
    userId,
  ]);

  const first = await database().connect();
  const second = await database().connect();
  try {
    await first.query("begin");
    await first.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await first.query("select balance from credit_balances where user_id = $1::uuid for update", [userId]);

    let secondFinished = false;
    const pending = (async () => {
      await second.query("begin");
      await second.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
      try {
        await second.query("select outcome from reserve_generation_credits('lyrics', $1::uuid)", [
          crypto.randomUUID(),
        ]);
        await second.query("commit");
        secondFinished = true;
        return "reserved";
      } catch (error) {
        await second.query("rollback");
        secondFinished = true;
        return error instanceof Error ? error.message : "failed";
      }
    })();

    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal(secondFinished, false);
    await first.query("update credit_balances set balance = 0 where user_id = $1::uuid", [userId]);
    await first.query("commit");

    const outcome = await pending;
    assert.match(outcome, /Insufficient credits/);
    assert.equal(await balanceOf(userId), 0);
    const reservations = await database().query(
      "select count(*)::int as count from credit_reservations where user_id = $1",
      [userId],
    );
    assert.equal(reservations.rows[0].count, 0);
  } finally {
    await first.query("rollback").catch(() => undefined);
    await second.query("rollback").catch(() => undefined);
    first.release();
    second.release();
  }
});

test("two parallel lyric requests spend 5 credits each when the balance covers both", async () => {
  const userId = await createUser();
  const clients = await Promise.all([database().connect(), database().connect()]);

  try {
    const results = await Promise.all(
      clients.map(async (client, index) => {
        try {
          await client.query("begin");
          await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
          const reserved = await client.query(
            "select outcome, amount from reserve_generation_credits('lyrics', $1::uuid)",
            [crypto.randomUUID()],
          );
          await client.query("commit");
          return { ok: true as const, index, outcome: reserved.rows[0].outcome as string };
        } catch (error) {
          await client.query("rollback");
          return { ok: false as const, index, message: error instanceof Error ? error.message : "failed" };
        }
      }),
    );

    assert.deepEqual(
      results.map((result) => result.ok),
      [true, true],
    );
    assert.equal(await balanceOf(userId), 0);
  } finally {
    for (const client of clients) client.release();
  }
});

test("a user cannot read another user's generation history", async () => {
  const owner = await createUser();
  const stranger = await createUser();
  const output = "Verse 1\nPrivate lyric that belongs to one account";
  const reserved = await withUser(owner, (client) =>
    client.query("select reservation_id from reserve_generation_credits('lyrics', $1::uuid)", [crypto.randomUUID()]),
  );
  await withUser(owner, (client) =>
    client.query("select generation_id from finalize_generation($1::uuid, $2::jsonb, $3)", [
      reserved.rows[0].reservation_id,
      JSON.stringify({ topic: "private train" }),
      output,
    ]),
  );

  const own = await asRole("authenticated", owner, (client) => client.query("select output from generations"));
  assert.deepEqual(
    own.rows.map((row) => row.output),
    [output],
  );

  const stolen = await asRole("authenticated", stranger, (client) =>
    client.query("select output from generations where user_id = $1", [owner]),
  );
  assert.equal(stolen.rows.length, 0);

  await assert.rejects(
    asRole("authenticated", stranger, (client) =>
      client.query("update generations set output = 'rewritten' where user_id = $1", [owner]),
    ),
    /permission denied/i,
  );
  await assert.rejects(
    asRole("anon", null, (client) => client.query("select output from generations")),
    /permission denied/i,
  );

  const stillPrivate = await database().query("select output from generations where user_id = $1", [owner]);
  assert.equal(stillPrivate.rows[0].output, output);
});
