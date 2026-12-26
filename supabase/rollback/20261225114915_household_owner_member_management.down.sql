-- Remove household member-management RPCs and audit infrastructure.
-- This drops the audit history created by this migration; take an export first if it must be retained.
revoke all on function public.household_remove_member(uuid,text) from public, anon, authenticated;
revoke all on function public.household_transfer_admin(uuid,text) from public, anon, authenticated;
revoke all on function public.is_current_household_admin() from public, anon, authenticated;
drop function if exists public.household_remove_member(uuid,text);
drop function if exists public.household_transfer_admin(uuid,text);
drop function if exists public.is_current_household_admin();
drop table if exists public.household_audit_log;
