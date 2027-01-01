-- Today dashboard + Date Spots (spec tables). Forward-only, additive.
-- WARNING: do not run until schema baseline drift is reconciled
-- (docs/MIGRATION_RECONCILIATION.md). App works local-first without it.
create table if not exists public.household_chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  area text not null default 'other' check (area in ('kitchen','bathroom','laundry','floors','outdoor','other')),
  cadence text not null default 'weekly' check (cadence in ('daily','weekly','biweekly','monthly','once')),
  interval_days int check (interval_days is null or interval_days between 1 and 365),
  assigned_to_user_id uuid references auth.users(id) on delete set null,
  last_done_at timestamptz, next_due_date date,
  is_active boolean not null default true,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.household_monitors (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  category text not null default 'home' check (category in ('home','vehicle','comms','admin','subscription')),
  check_cadence_days int not null default 7 check (check_cadence_days between 1 and 365),
  last_checked_at timestamptz,
  last_status text not null default 'ok' check (last_status in ('ok','watch','action')),
  notes text check (char_length(notes) <= 500), next_check_date date,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.household_date_spots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  area text check (char_length(area) <= 60),
  category text not null default 'cafe' check (category in ('cafe','beach','trail','market','culture','staycation','home_date')),
  cost_tier text not null default '$' check (cost_tier in ('free','$','$$','$$$')),
  setting text not null default 'hybrid' check (setting in ('indoor','outdoor','hybrid')),
  weather_fit text not null default 'any' check (weather_fit in ('any','sunny','rainy_ok','cool')),
  status text not null default 'idea' check (status in ('idea','shortlist','visited','archived')),
  is_next_up boolean not null default false,
  rating int check (rating is null or rating between 1 and 5),
  notes text check (char_length(notes) <= 500),
  url text check (url is null or url ~* '^https://'),
  visited_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists household_chores_due_idx on public.household_chores (household_id, next_due_date) where is_active;
create index if not exists household_monitors_due_idx on public.household_monitors (household_id, next_check_date);
create index if not exists household_date_spots_household_idx on public.household_date_spots (household_id, status);
create unique index if not exists household_date_spots_one_next_up on public.household_date_spots (household_id) where is_next_up;
do $$
declare t text;
begin
  foreach t in array array['household_chores','household_monitors','household_date_spots'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_household', t);
    execute format('create policy %I on public.%I for all to authenticated using (exists (select 1 from public.household_members m where m.household_id = %I.household_id and m.user_id = auth.uid())) with check (exists (select 1 from public.household_members m where m.household_id = %I.household_id and m.user_id = auth.uid()))', t || '_household', t, t, t);
    execute format('drop policy if exists account_active_guard on public.%I', t);
    execute format('create policy account_active_guard on public.%I as restrictive for all to authenticated using (private.account_is_active()) with check (private.account_is_active())', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
create or replace function public.get_today_dashboard(p_household_id uuid, p_date date default current_date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.household_members m where m.household_id = p_household_id and m.user_id = auth.uid()) then
    raise exception 'not a household member';
  end if;
  return jsonb_build_object(
    'date', p_date,
    'bills', coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.description,'amount',r.amount,'dueDate',r.next_due,'isOverdue',r.next_due < p_date) order by r.next_due)
      from public.recurring_expenses r where r.household_id = p_household_id and r.is_active and r.next_due <= p_date + 7), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'dueAt',r.remind_at) order by r.remind_at)
      from public.reminders r where r.household_id = p_household_id and r.status = 'pending' and r.remind_at < (p_date + 1)::timestamptz), '[]'::jsonb),
    'cleaning', coalesce((select jsonb_agg(to_jsonb(c) order by c.next_due_date)
      from public.household_chores c where c.household_id = p_household_id and c.is_active and c.next_due_date <= p_date), '[]'::jsonb),
    'monitors', coalesce((select jsonb_agg(to_jsonb(m) order by m.next_check_date)
      from public.household_monitors m where m.household_id = p_household_id and (m.next_check_date <= p_date or m.last_status <> 'ok')), '[]'::jsonb));
end $$;
revoke all on function public.get_today_dashboard(uuid, date) from public, anon;
grant execute on function public.get_today_dashboard(uuid, date) to authenticated;
