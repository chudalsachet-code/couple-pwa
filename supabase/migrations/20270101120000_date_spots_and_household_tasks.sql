-- Date Spots + household tasks. Additive, idempotent.
-- WARNING: do not run until the schema baseline drift is reconciled
-- (docs/MIGRATION_RECONCILIATION.md). The app works without these tables:
-- date spots currently live in the life blob / life_state sync.
create table if not exists public.date_spots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  suburb text check (char_length(suburb) <= 60),
  budget text check (char_length(budget) <= 30),
  vibe text check (char_length(vibe) <= 30),
  map_url text check (map_url is null or map_url ~* '^https://'),
  status text not null default 'Want to go'
    check (status in ('Want to go', 'Planned', 'Visited')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.household_tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'Cleaning'
    check (kind in ('Cleaning', 'Monitoring', 'Other')),
  assigned_to uuid references auth.users(id) on delete set null,
  due_on date,
  done_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.date_spots enable row level security;
alter table public.household_tasks enable row level security;
drop policy if exists date_spots_household on public.date_spots;
create policy date_spots_household on public.date_spots
  for all to authenticated
  using (exists (select 1 from public.household_members m
                 where m.household_id = date_spots.household_id
                   and m.user_id = auth.uid()))
  with check (created_by = auth.uid()
    and exists (select 1 from public.household_members m
                where m.household_id = date_spots.household_id
                  and m.user_id = auth.uid()));
drop policy if exists household_tasks_household on public.household_tasks;
create policy household_tasks_household on public.household_tasks
  for all to authenticated
  using (exists (select 1 from public.household_members m
                 where m.household_id = household_tasks.household_id
                   and m.user_id = auth.uid()))
  with check (created_by = auth.uid()
    and exists (select 1 from public.household_members m
                where m.household_id = household_tasks.household_id
                  and m.user_id = auth.uid()));
revoke all on public.date_spots from public, anon;
revoke all on public.household_tasks from public, anon;
revoke truncate, references, trigger on public.date_spots from authenticated;
revoke truncate, references, trigger on public.household_tasks from authenticated;
grant select, insert, update, delete on public.date_spots to authenticated;
grant select, insert, update, delete on public.household_tasks to authenticated;
drop policy if exists account_active_guard on public.date_spots;
create policy account_active_guard on public.date_spots as restrictive for all to authenticated
  using (private.account_is_active()) with check (private.account_is_active());
drop policy if exists account_active_guard on public.household_tasks;
create policy account_active_guard on public.household_tasks as restrictive for all to authenticated
  using (private.account_is_active()) with check (private.account_is_active());
