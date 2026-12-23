drop function if exists public.delete_my_account(text), public.owner_overview(), public.owner_set_suspended(uuid,boolean), public.owner_revoke_invite(uuid);
drop function if exists private.delete_my_account(text), private.owner_overview(), private.owner_set_suspended(uuid,boolean), private.owner_revoke_invite(uuid), private.require_owner();
drop trigger if exists assign_member_color_trigger on public.household_members;
drop function if exists private.assign_member_color();
drop index if exists public.household_members_color_key;
alter table public.household_members drop column if exists color_index;
