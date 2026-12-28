-- Life features (goals, budgets, borrowed, chores, pantry, documents,
-- free days, date ideas). Additive + idempotent. The app works without
-- this table (data stays on the device); applying it prepares sync.
-- Household members can read; only the owner writes their own row.
create table if not exists public.life_state (
  household_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
alter table public.life_state enable row level security;
drop policy if exists life_state_read on public.life_state;
create policy life_state_read on public.life_state
  for select to authenticated
  using (exists (select 1 from public.household_members m
                 where m.household_id = life_state.household_id
                   and m.user_id = auth.uid()));
drop policy if exists life_state_write on public.life_state;
create policy life_state_write on public.life_state
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
revoke all on public.life_state from anon;
grant select, insert, update, delete on public.life_state to authenticated;
-- Same protections as the other household tables: no anonymous or TRUNCATE
-- access, and suspended accounts are blocked.
revoke all on public.life_state from public, anon;
revoke truncate, references, trigger on public.life_state from authenticated;
drop policy if exists account_active_guard on public.life_state;
create policy account_active_guard on public.life_state as restrictive for all to authenticated
  using (private.account_is_active()) with check (private.account_is_active());
