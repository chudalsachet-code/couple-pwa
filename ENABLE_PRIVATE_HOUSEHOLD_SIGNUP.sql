-- Independent household creation for new Our Roster accounts.
-- Run once in Supabase SQL Editor before enabling public account creation.
-- Existing household membership and data are left untouched.

alter table public.households
  add column if not exists created_by uuid references auth.users(id) on delete set null;

alter table public.households enable row level security;
alter table public.household_members enable row level security;

grant select, insert on public.households to authenticated;
grant select, insert on public.household_members to authenticated;

drop policy if exists "users create their own household" on public.households;
create policy "users create their own household"
on public.households for insert to authenticated
with check (created_by = auth.uid());

drop policy if exists "household creators and members can view household" on public.households;
create policy "household creators and members can view household"
on public.households for select to authenticated
using (
  created_by = auth.uid()
  or exists (
    select 1 from public.household_members hm
    where hm.household_id = households.id and hm.user_id = auth.uid()
  )
);

drop policy if exists "users can view their own membership" on public.household_members;
create policy "users can view their own membership"
on public.household_members for select to authenticated
using (user_id = auth.uid());

drop policy if exists "household creators can add themselves as admin" on public.household_members;
create policy "household creators can add themselves as admin"
on public.household_members for insert to authenticated
with check (
  user_id = auth.uid()
  and role = 'admin'
  and exists (
    select 1 from public.households h
    where h.id = household_id and h.created_by = auth.uid()
  )
);

-- Note: all application data tables must retain their existing household-scoped
-- RLS policies. This migration does not grant cross-household access.
