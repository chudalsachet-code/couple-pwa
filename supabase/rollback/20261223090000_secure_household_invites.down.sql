-- BEST-EFFORT ROLLBACK for 20261223090000_secure_household_invites.sql
-- Written 2026-12-26 from the migration source; NOT tested against production.
-- Run only in reverse migration order, and tell Muse first.
-- Effect: invite codes stop working and the invite table is dropped
-- (outstanding codes are lost — that is the point of rolling back).
-- NOT reversed: people who already joined a household via an invite stay
-- members, and invite codes already stripped from Auth metadata stay stripped.

-- Restore the pre-invite signup trigger behaviour: every registration is a
-- pending signup request for admin approval; no invite branch.
create or replace function private.create_account_signup_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text := left(trim(coalesce(new.raw_user_meta_data->>'name','Member')),40);
begin
  insert into public.account_signup_requests(user_id,email,display_name,household_name)
  values(new.id,coalesce(new.email,''),coalesce(nullif(v_display_name,''),'Member'),coalesce(new.raw_user_meta_data->>'household_name','My household'))
  on conflict(user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_account_signup_request() from public, anon, authenticated;
-- Trigger on_auth_user_created_signup_request already points at this function.

drop function if exists public.create_household_invite();
drop function if exists private.create_household_invite();
drop table if exists public.household_invites;
