-- Fortnightly income per household member, for the Money in, money out
-- dashboard. Additive + idempotent. The app works without this table
-- (income is kept on the device); applying it shares each person's
-- income read-only with their household. Only you can write your row.
create table if not exists public.member_income (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null default 0 check (amount >= 0),
  anchor_date date,
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

alter table public.member_income enable row level security;

drop policy if exists member_income_household_read on public.member_income;
create policy member_income_household_read on public.member_income
  for select to authenticated
  using (exists (
    select 1 from public.household_members hm
    where hm.household_id = member_income.household_id
      and hm.user_id = auth.uid()
  ));

drop policy if exists member_income_own_write on public.member_income;
create policy member_income_own_write on public.member_income
  for all to authenticated
  using (user_id = auth.uid() and exists (
    select 1 from public.household_members hm
    where hm.household_id = member_income.household_id
      and hm.user_id = auth.uid()
  ))
  with check (user_id = auth.uid() and exists (
    select 1 from public.household_members hm
    where hm.household_id = member_income.household_id
      and hm.user_id = auth.uid()
  ));
-- Table privileges (RLS above still restricts which rows each person sees).
revoke all on public.member_income from anon;
grant select, insert, update, delete on public.member_income to authenticated;
-- Same protections as the other household tables: no anonymous or TRUNCATE
-- access, and suspended accounts are blocked.
revoke all on public.member_income from public, anon;
revoke truncate, references, trigger on public.member_income from authenticated;
drop policy if exists account_active_guard on public.member_income;
create policy account_active_guard on public.member_income as restrictive for all to authenticated
  using (private.account_is_active()) with check (private.account_is_active());
