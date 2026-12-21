-- Superseded secure household-signup permissions.
-- Run ADMIN_ACCOUNT_APPROVAL.sql to enable the complete approval workflow.
-- This file deliberately does NOT grant users direct household-creation rights.

alter table public.households
  add column if not exists created_by uuid references auth.users(id) on delete set null;

alter table public.households enable row level security;
alter table public.household_members enable row level security;

grant select on public.households to authenticated;
grant select on public.household_members to authenticated;
revoke insert on public.households from authenticated;
revoke insert on public.household_members from authenticated;

drop policy if exists "users create their own household" on public.households;
drop policy if exists "household creators can add themselves as admin" on public.household_members;
