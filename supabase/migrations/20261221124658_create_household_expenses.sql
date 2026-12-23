-- Recovered source for already-applied migration 20261221124658.
-- Reconstructed from the explicitly marked applied setup script and verified against live columns,
-- constraints, indexes, RLS policies, and authenticated CRUD grants. Do not reapply to production.
-- Household access is enforced by the existing public.is_household_member(uuid) helper.
create table if not exists public.household_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete restrict,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  description text not null check (char_length(btrim(description)) between 1 and 180),
  category text not null default 'General' check (char_length(btrim(category)) between 1 and 40),
  amount numeric(12,2) not null check (amount > 0),
  paid_by text not null check (paid_by in ('Sachet','Sandhya')),
  spent_on date not null default current_date,
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists household_expenses_household_date_idx
  on public.household_expenses (household_id, spent_on desc, created_at desc);
create index if not exists household_expenses_household_payer_idx
  on public.household_expenses (household_id, paid_by);
alter table public.household_expenses enable row level security;
drop policy if exists "Household members can read expenses" on public.household_expenses;
drop policy if exists "Household members can add expenses" on public.household_expenses;
drop policy if exists "Household members can edit expenses" on public.household_expenses;
drop policy if exists "Household members can delete expenses" on public.household_expenses;
create policy "Household members can read expenses"
  on public.household_expenses for select to authenticated
  using (public.is_household_member(household_id));
create policy "Household members can add expenses"
  on public.household_expenses for insert to authenticated
  with check (created_by = (select auth.uid()) and public.is_household_member(household_id));
create policy "Household members can edit expenses"
  on public.household_expenses for update to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));
create policy "Household members can delete expenses"
  on public.household_expenses for delete to authenticated
  using (public.is_household_member(household_id));
grant select, insert, update, delete on public.household_expenses to authenticated;
