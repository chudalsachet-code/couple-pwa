-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Additive recurring cadence and household-memorized expense categories.
-- Existing recurring rows retain their due dates; their anchor is initialized from next_due.
alter table public.recurring_expenses
  add column if not exists anchor_date date;

update public.recurring_expenses set anchor_date = next_due where anchor_date is null;
alter table public.recurring_expenses alter column anchor_date set default current_date;
alter table public.recurring_expenses alter column anchor_date set not null;

alter table public.recurring_expenses
  drop constraint if exists recurring_expenses_billing_cycle_check;
alter table public.recurring_expenses
  add constraint recurring_expenses_billing_cycle_check
  check (billing_cycle in ('daily','weekly','fortnightly','monthly','quarterly','yearly'));

create table if not exists public.household_expense_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (char_length(btrim(category)) between 1 and 40),
  category_key text not null check (char_length(category_key) between 1 and 40),
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint household_expense_categories_household_key unique (household_id, category_key)
);

create index if not exists household_expense_categories_recent_idx
  on public.household_expense_categories (household_id, last_used_at desc);

alter table public.household_expense_categories enable row level security;
drop policy if exists "Household members can read expense categories" on public.household_expense_categories;
create policy "Household members can read expense categories" on public.household_expense_categories
  for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "Household members can add expense categories" on public.household_expense_categories;
create policy "Household members can add expense categories" on public.household_expense_categories
  for insert to authenticated with check (created_by = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists "Household members can update expense categories" on public.household_expense_categories;
create policy "Household members can update expense categories" on public.household_expense_categories
  for update to authenticated using (public.is_household_member(household_id))
  with check (created_by = (select auth.uid()) and public.is_household_member(household_id));

revoke all on public.household_expense_categories from anon, public;
grant select, insert, update on public.household_expense_categories to authenticated;

