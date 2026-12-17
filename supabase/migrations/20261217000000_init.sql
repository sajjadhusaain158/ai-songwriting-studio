-- MelodyAI account, credit, and history schema.
-- Apply this file first, then 20261217171000_credit_reservations.sql.
-- That second migration gives new accounts 10 credits and replaces the 1-credit debit below.
-- This file does not insert sample users or generations.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (
    display_name is null or char_length(display_name) between 1 and 80
  )
);

create table public.credit_balances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint credit_balances_nonnegative check (balance >= 0)
);

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  input jsonb not null,
  output text not null,
  created_at timestamptz not null default now(),
  constraint generations_type_check check (type in ('lyrics', 'music_prompt')),
  constraint generations_output_length check (char_length(output) between 1 and 12000),
  constraint generations_input_object check (jsonb_typeof(input) = 'object')
);

create index generations_user_created_idx
  on public.generations (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.credit_balances enable row level security;
alter table public.generations enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.credit_balances from anon, authenticated;
revoke all on table public.generations from anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select on table public.credit_balances to authenticated;
grant select on table public.generations to authenticated;

create policy "read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "read own credits"
  on public.credit_balances
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "read own generations"
  on public.generations
  for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create trigger credit_balances_touch_updated_at
  before update on public.credit_balances
  for each row execute function public.touch_updated_at();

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
  values (new.id, 0);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Debits 1 credit and stores the generation in one transaction.
-- The balance update is the only write path for credits.
create or replace function public.consume_credit_and_save_generation(
  p_type text,
  p_input jsonb,
  p_output text
)
returns table (id uuid, balance integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_balance integer;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_type not in ('lyrics', 'music_prompt') then
    raise exception 'Invalid generation type';
  end if;

  if p_output is null or char_length(p_output) < 1 or char_length(p_output) > 12000 then
    raise exception 'Invalid output length';
  end if;

  if p_input is null or jsonb_typeof(p_input) <> 'object' then
    raise exception 'Invalid input';
  end if;

  update public.credit_balances
  set balance = balance - 1
  where user_id = v_uid
    and balance >= 1
  returning credit_balances.balance into v_balance;

  if not found then
    raise exception 'Insufficient credits';
  end if;

  insert into public.generations (user_id, type, input, output)
  values (v_uid, p_type, p_input, p_output)
  returning generations.id into v_id;

  return query select v_id, v_balance;
end;
$$;

revoke all on function public.consume_credit_and_save_generation(text, jsonb, text) from public, anon;
grant execute on function public.consume_credit_and_save_generation(text, jsonb, text) to authenticated;
