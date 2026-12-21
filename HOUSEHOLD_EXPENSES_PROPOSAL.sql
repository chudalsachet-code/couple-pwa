-- REVIEW ONLY: household expenses schema proposal.
-- Not applied to Supabase production. Apply only after reviewing access model.
create table if not exists public.household_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  description text not null check (length(btrim(description)) between 1 and 180),
  category text not null default 'General',
  amount numeric(12,2) not null check (amount > 0),
  paid_by text not null check (paid_by in ('Sachet','Sandhya')),
  spent_on date not null default current_date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists household_expenses_household_date_idx
  on public.household_expenses (household_id, spent_on desc);
create index if not exists household_expenses_household_payer_idx
  on public.household_expenses (household_id, paid_by);
alter table public.household_expenses enable row level security;
create policy "Household members can read expenses"
  on public.household_expenses for select to authenticated
  using (exists (
    select 1 from public.household_members hm
    where hm.household_id = household_expenses.household_id
      and hm.user_id = (select auth.uid())
  ));
create policy "Household members can add expenses"
  on public.household_expenses for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.household_members hm
      where hm.household_id = household_expenses.household_id
        and hm.user_id = (select auth.uid())
    )
  );
create policy "Household members can edit expenses"
  on public.household_expenses for update to authenticated
  using (exists (
    select 1 from public.household_members hm
    where hm.household_id = household_expenses.household_id
      and hm.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.household_members hm
    where hm.household_id = household_expenses.household_id
      and hm.user_id = (select auth.uid())
  ));
create policy "Household members can delete expenses"
  on public.household_expenses for delete to authenticated
  using (exists (
    select 1 from public.household_members hm
    where hm.household_id = household_expenses.household_id
      and hm.user_id = (select auth.uid())
  ));
grant select, insert, update, delete on public.household_expenses to authenticated;
