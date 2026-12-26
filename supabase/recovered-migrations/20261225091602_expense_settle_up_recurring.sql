-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Additive: who an expense is shared with, settlement entries, and monthly recurring expenses.
alter table public.household_expenses
  add column if not exists split_between uuid[],
  add column if not exists is_settlement boolean not null default false,
  add column if not exists settled_at timestamptz,
  add column if not exists recurring_id uuid;

-- A recurring expense is added at most once per due date, even if two devices try.
create unique index if not exists household_expenses_recurring_once
  on public.household_expenses (recurring_id, spent_on) where recurring_id is not null;

create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 180),
  category text not null default 'Rent & bills' check (char_length(btrim(category)) between 1 and 40),
  amount numeric(12,2) not null check (amount > 0),
  paid_by text not null check (char_length(btrim(paid_by)) between 1 and 40),
  split_between uuid[],
  day_of_month int not null check (day_of_month between 1 and 31),
  next_due date not null,
  created_at timestamptz not null default now()
);
create index if not exists recurring_expenses_household_idx on public.recurring_expenses (household_id, next_due);
create index if not exists recurring_expenses_created_by_idx on public.recurring_expenses (created_by);

alter table public.recurring_expenses enable row level security;
drop policy if exists "Household members can read recurring expenses" on public.recurring_expenses;
create policy "Household members can read recurring expenses" on public.recurring_expenses
  for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "Household members can add recurring expenses" on public.recurring_expenses;
create policy "Household members can add recurring expenses" on public.recurring_expenses
  for insert to authenticated with check (created_by = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists "Household members can edit recurring expenses" on public.recurring_expenses;
create policy "Household members can edit recurring expenses" on public.recurring_expenses
  for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "Household members can delete recurring expenses" on public.recurring_expenses;
create policy "Household members can delete recurring expenses" on public.recurring_expenses
  for delete to authenticated using (public.is_household_member(household_id));
revoke all on public.recurring_expenses from anon;
grant select, insert, update, delete on public.recurring_expenses to authenticated;

-- Keep the payer name on monthly expenses correct when a member renames themselves.
create or replace function private.rename_recurring_payer() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.display_name is distinct from new.display_name and btrim(coalesce(new.display_name,'')) <> '' then
    update public.recurring_expenses set paid_by = btrim(new.display_name)
      where household_id = new.household_id and lower(btrim(paid_by)) = lower(btrim(coalesce(old.display_name,'')));
  end if;
  return new;
end $$;
revoke all on function private.rename_recurring_payer() from public, anon, authenticated;
drop trigger if exists rename_recurring_payer_trigger on public.household_members;
create trigger rename_recurring_payer_trigger after update of display_name on public.household_members
  for each row execute function private.rename_recurring_payer();

