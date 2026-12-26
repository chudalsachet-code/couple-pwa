-- Family map: opt-in live location, visible only to the household owner.
--
-- Each member who turns on "Share my location" keeps ONE row here (their
-- latest position). Turning sharing off deletes the row. Row Level Security:
--   * a user can insert/update/delete/select only their OWN row, and only
--     for a household they belong to;
--   * the household owner (household_members.role = 'admin') can SELECT rows
--     of current members of their own household — nobody else can;
--   * suspended accounts are blocked like every other table.
-- Safe to run once in the Supabase SQL Editor. Creates one new table only.

create table if not exists public.member_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy double precision check (accuracy is null or accuracy >= 0),
  updated_at timestamptz not null default now()
);
create index if not exists member_locations_household_idx
  on public.member_locations (household_id);

alter table public.member_locations enable row level security;

drop policy if exists member_locations_select on public.member_locations;
create policy member_locations_select on public.member_locations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      -- Household owner only, and only while the sharer is still a member.
      exists (
        select 1 from public.household_members hm
        where hm.household_id = member_locations.household_id
          and hm.user_id = (select auth.uid())
          and hm.role = 'admin'
      )
      and exists (
        select 1 from public.household_members hm
        where hm.household_id = member_locations.household_id
          and hm.user_id = member_locations.user_id
      )
    )
  );

drop policy if exists member_locations_insert on public.member_locations;
create policy member_locations_insert on public.member_locations
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_household_member(household_id)
  );

drop policy if exists member_locations_update on public.member_locations;
create policy member_locations_update on public.member_locations
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_household_member(household_id)
  );

drop policy if exists member_locations_delete on public.member_locations;
create policy member_locations_delete on public.member_locations
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Suspended-account guard, same pattern as 20261225115814.
drop policy if exists account_active_guard on public.member_locations;
create policy account_active_guard on public.member_locations
  as restrictive for all to authenticated
  using (private.account_is_active())
  with check (private.account_is_active());
drop trigger if exists reject_suspended_account_write on public.member_locations;
create trigger reject_suspended_account_write
  before insert or update on public.member_locations
  for each row execute function private.reject_suspended_account_write();

revoke all on public.member_locations from public, anon, authenticated;
grant select, insert, update, delete on public.member_locations to authenticated;
