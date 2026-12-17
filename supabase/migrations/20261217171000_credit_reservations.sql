-- Atomic credit holds for lyric and music generation.
-- New accounts receive 10 credits. Lyrics cost 5. Music prompts cost 2.
-- The user id always comes from auth.uid(). Callers cannot pass a user id or a balance.

create table if not exists public.generation_prices (
  generation_type text primary key,
  cost integer not null,
  constraint generation_prices_cost_positive check (cost > 0),
  constraint generation_prices_type_check check (generation_type in ('lyrics', 'music_prompt'))
);

insert into public.generation_prices (generation_type, cost)
values ('lyrics', 5), ('music_prompt', 2)
on conflict (generation_type) do update set cost = excluded.cost;

create table if not exists public.credit_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key uuid not null,
  generation_type text not null,
  amount integer not null,
  status text not null,
  generation_id uuid references public.generations (id) on delete set null,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint credit_reservations_type_check check (generation_type in ('lyrics', 'music_prompt')),
  constraint credit_reservations_amount_positive check (amount > 0),
  constraint credit_reservations_status_check check (status in ('reserved', 'finalized', 'released')),
  constraint credit_reservations_error_length check (error_code is null or char_length(error_code) between 1 and 40),
  constraint credit_reservations_user_key_unique unique (user_id, idempotency_key)
);

create index if not exists credit_reservations_user_status_idx
  on public.credit_reservations (user_id, status);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reservation_id uuid references public.credit_reservations (id) on delete set null,
  generation_id uuid references public.generations (id) on delete set null,
  entry_type text not null,
  amount integer not null,
  balance_after integer not null,
  created_at timestamptz not null default now(),
  constraint credit_transactions_type_check check (entry_type in ('grant', 'debit', 'refund')),
  constraint credit_transactions_amount_positive check (amount > 0),
  constraint credit_transactions_balance_nonnegative check (balance_after >= 0)
);

create unique index if not exists credit_transactions_one_grant_per_user
  on public.credit_transactions (user_id)
  where entry_type = 'grant';

create unique index if not exists credit_transactions_one_debit_per_reservation
  on public.credit_transactions (reservation_id)
  where entry_type = 'debit' and reservation_id is not null;

create index if not exists credit_transactions_user_created_idx
  on public.credit_transactions (user_id, created_at desc);

alter table public.generation_prices enable row level security;
alter table public.credit_reservations enable row level security;
alter table public.credit_transactions enable row level security;

revoke all on table public.generation_prices from public, anon, authenticated;
revoke all on table public.credit_reservations from public, anon, authenticated;
revoke all on table public.credit_transactions from public, anon, authenticated;

grant select on table public.credit_reservations to authenticated;
grant select on table public.credit_transactions to authenticated;

drop policy if exists "read own credit reservations" on public.credit_reservations;
create policy "read own credit reservations"
  on public.credit_reservations
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "read own credit transactions" on public.credit_transactions;
create policy "read own credit transactions"
  on public.credit_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), '')
  );

  insert into public.credit_balances (user_id, balance)
  values (new.id, 10);

  insert into public.credit_transactions (user_id, entry_type, amount, balance_after)
  values (new.id, 'grant', 10, 10);

  return new;
end;
$$;

-- Lock credit_balances first, then credit_reservations, in every function below.
create or replace function public.reserve_generation_credits(
  p_type text,
  p_idempotency_key uuid
)
returns table (
  reservation_id uuid,
  outcome text,
  amount integer,
  balance integer,
  generation_id uuid,
  output text,
  error_code text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_cost integer;
  v_balance integer;
  v_released integer;
  v_existing public.credit_reservations%rowtype;
  v_saved text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_idempotency_key is null then
    raise exception 'Invalid idempotency key' using errcode = '22023';
  end if;

  if p_type is null or p_type not in ('lyrics', 'music_prompt') then
    raise exception 'Invalid generation type' using errcode = '22023';
  end if;

  select generation_prices.cost
  into v_cost
  from public.generation_prices
  where generation_prices.generation_type = p_type;

  if v_cost is null then
    raise exception 'Invalid generation type' using errcode = '22023';
  end if;

  select credit_balances.balance
  into v_balance
  from public.credit_balances
  where credit_balances.user_id = v_uid
  for update;

  if not found then
    raise exception 'Credit balance is missing' using errcode = 'P0002';
  end if;

  with expired as (
    update public.credit_reservations
    set status = 'released',
        error_code = 'EXPIRED',
        updated_at = now()
    where credit_reservations.user_id = v_uid
      and credit_reservations.status = 'reserved'
      and credit_reservations.expires_at <= now()
    returning credit_reservations.amount as hold_amount
  )
  select coalesce(sum(expired.hold_amount), 0)::integer
  into v_released
  from expired;

  if v_released > 0 then
    update public.credit_balances
    set balance = credit_balances.balance + v_released
    where credit_balances.user_id = v_uid
    returning credit_balances.balance into v_balance;
  end if;

  select *
  into v_existing
  from public.credit_reservations
  where credit_reservations.user_id = v_uid
    and credit_reservations.idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_existing.status = 'finalized' then
      select generations.output
      into v_saved
      from public.generations
      where generations.id = v_existing.generation_id
        and generations.user_id = v_uid;

      reservation_id := v_existing.id;
      outcome := 'replay_success';
      amount := v_existing.amount;
      balance := v_balance;
      generation_id := v_existing.generation_id;
      output := v_saved;
      error_code := null;
      return next;
      return;
    end if;

    if v_existing.status = 'reserved' and v_existing.expires_at > now() then
      reservation_id := v_existing.id;
      outcome := 'in_progress';
      amount := v_existing.amount;
      balance := v_balance;
      generation_id := null;
      output := null;
      error_code := null;
      return next;
      return;
    end if;

    reservation_id := v_existing.id;
    outcome := 'replay_failure';
    amount := v_existing.amount;
    balance := v_balance;
    generation_id := null;
    output := null;
    error_code := coalesce(v_existing.error_code, 'RELEASED');
    return next;
    return;
  end if;

  update public.credit_balances
  set balance = credit_balances.balance - v_cost
  where credit_balances.user_id = v_uid
    and credit_balances.balance >= v_cost
  returning credit_balances.balance into v_balance;

  if not found then
    raise exception 'Insufficient credits' using errcode = 'P0001';
  end if;

  insert into public.credit_reservations (
    user_id,
    idempotency_key,
    generation_type,
    amount,
    status,
    expires_at
  )
  values (
    v_uid,
    p_idempotency_key,
    p_type,
    v_cost,
    'reserved',
    now() + interval '3 minutes'
  )
  returning credit_reservations.id into reservation_id;

  outcome := 'created';
  amount := v_cost;
  balance := v_balance;
  generation_id := null;
  output := null;
  error_code := null;
  return next;
end;
$$;

create or replace function public.finalize_generation(
  p_reservation_id uuid,
  p_input jsonb,
  p_output text
)
returns table (
  generation_id uuid,
  balance integer,
  output text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_reservation public.credit_reservations%rowtype;
  v_generation_id uuid;
  v_output text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_reservation_id is null then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  if p_output is null or char_length(p_output) < 1 or char_length(p_output) > 12000 then
    raise exception 'Invalid output length' using errcode = '22023';
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    raise exception 'Invalid input' using errcode = '22023';
  end if;

  select credit_balances.balance
  into v_balance
  from public.credit_balances
  where credit_balances.user_id = v_uid
  for update;

  if not found then
    raise exception 'Credit balance is missing' using errcode = 'P0002';
  end if;

  select *
  into v_reservation
  from public.credit_reservations
  where credit_reservations.id = p_reservation_id
    and credit_reservations.user_id = v_uid
  for update;

  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  if v_reservation.status = 'finalized' then
    select generations.output
    into v_output
    from public.generations
    where generations.id = v_reservation.generation_id
      and generations.user_id = v_uid;

    generation_id := v_reservation.generation_id;
    balance := v_balance;
    output := v_output;
    return next;
    return;
  end if;

  if v_reservation.status <> 'reserved' then
    raise exception 'Reservation is closed' using errcode = 'P0002';
  end if;

  if v_reservation.expires_at <= now() then
    update public.credit_balances
    set balance = credit_balances.balance + v_reservation.amount
    where credit_balances.user_id = v_uid;

    update public.credit_reservations
    set status = 'released',
        error_code = 'EXPIRED',
        updated_at = now()
    where credit_reservations.id = v_reservation.id;

    raise exception 'Reservation expired' using errcode = 'P0002';
  end if;

  insert into public.generations (user_id, type, input, output)
  values (v_uid, v_reservation.generation_type, p_input, p_output)
  returning generations.id into v_generation_id;

  insert into public.credit_transactions (
    user_id,
    reservation_id,
    generation_id,
    entry_type,
    amount,
    balance_after
  )
  values (
    v_uid,
    v_reservation.id,
    v_generation_id,
    'debit',
    v_reservation.amount,
    v_balance
  );

  update public.credit_reservations
  set status = 'finalized',
      generation_id = v_generation_id,
      error_code = null,
      updated_at = now()
  where credit_reservations.id = v_reservation.id;

  generation_id := v_generation_id;
  balance := v_balance;
  output := p_output;
  return next;
end;
$$;

create or replace function public.release_generation_credits(
  p_reservation_id uuid,
  p_error_code text
)
returns table (
  balance integer,
  status text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_reservation public.credit_reservations%rowtype;
  v_error text := left(coalesce(nullif(btrim(p_error_code), ''), 'FAILED'), 40);
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_reservation_id is null then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  select credit_balances.balance
  into v_balance
  from public.credit_balances
  where credit_balances.user_id = v_uid
  for update;

  if not found then
    raise exception 'Credit balance is missing' using errcode = 'P0002';
  end if;

  select *
  into v_reservation
  from public.credit_reservations
  where credit_reservations.id = p_reservation_id
    and credit_reservations.user_id = v_uid
  for update;

  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  if v_reservation.status = 'finalized' then
    balance := v_balance;
    status := 'already_finalized';
    return next;
    return;
  end if;

  if v_reservation.status = 'released' then
    balance := v_balance;
    status := 'already_released';
    return next;
    return;
  end if;

  update public.credit_balances
  set balance = credit_balances.balance + v_reservation.amount
  where credit_balances.user_id = v_uid
  returning credit_balances.balance into v_balance;

  update public.credit_reservations
  set status = 'released',
      error_code = v_error,
      updated_at = now()
  where credit_reservations.id = v_reservation.id;

  balance := v_balance;
  status := 'released';
  return next;
end;
$$;

drop function if exists public.consume_credit_and_save_generation(text, jsonb, text);

revoke all on function public.reserve_generation_credits(text, uuid) from public, anon;
revoke all on function public.finalize_generation(uuid, jsonb, text) from public, anon;
revoke all on function public.release_generation_credits(uuid, text) from public, anon;

grant execute on function public.reserve_generation_credits(text, uuid) to authenticated;
grant execute on function public.finalize_generation(uuid, jsonb, text) to authenticated;
grant execute on function public.release_generation_credits(uuid, text) to authenticated;
