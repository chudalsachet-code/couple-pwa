-- Food & calories log. Additive + idempotent. The app works without
-- this table (entries are kept on the device); applying it lets the
-- log sync across your phones later. Only you can read/write your rows.
create table if not exists public.food_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null default current_date,
  meal text not null default 'Meal',
  description text not null,
  kcal integer not null check (kcal >= 0),
  protein integer not null default 0,
  carbs integer not null default 0,
  fat integer not null default 0,
  source text not null default 'typed',
  created_at timestamptz not null default now()
);
create index if not exists food_log_user_date_idx on public.food_log (user_id, log_date);
alter table public.food_log enable row level security;
drop policy if exists food_log_own on public.food_log;
create policy food_log_own on public.food_log
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
-- Table privileges (RLS above still restricts which rows each person sees).
revoke all on public.food_log from anon;
grant select, insert, update, delete on public.food_log to authenticated;
-- Same protections as the other household tables: no anonymous or TRUNCATE
-- access, and suspended accounts are blocked.
revoke all on public.food_log from public, anon;
revoke truncate, references, trigger on public.food_log from authenticated;
drop policy if exists account_active_guard on public.food_log;
create policy account_active_guard on public.food_log as restrictive for all to authenticated
  using (private.account_is_active()) with check (private.account_is_active());
