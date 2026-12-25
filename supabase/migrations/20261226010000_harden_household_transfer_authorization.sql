-- Re-check household-admin authority after taking the household lock.
-- This closes a race where a concurrent ownership transfer could demote the caller
-- while a second transfer request was waiting for the same household row lock.

create or replace function public.household_transfer_admin(p_target_user uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid := auth.uid();
  v_household uuid;
  v_target_name text;
begin
  if v_actor is null then raise exception 'Sign in required.' using errcode='42501'; end if;
  select hm.household_id into v_household from public.household_members hm
    where hm.user_id=v_actor and hm.role='admin' limit 1;
  if v_household is null then raise exception 'Only this household admin can transfer ownership.' using errcode='42501'; end if;

  perform 1 from public.households h where h.id=v_household for update;

  -- Authorization may have changed while this request waited for the lock.
  if not exists (select 1 from public.household_members hm
    where hm.household_id=v_household and hm.user_id=v_actor and hm.role='admin') then
    raise exception 'Household admin privileges changed. Refresh and try again.' using errcode='42501';
  end if;

  if p_target_user is null or p_target_user=v_actor then raise exception 'Choose another household member.'; end if;
  select hm.display_name into v_target_name from public.household_members hm
    where hm.household_id=v_household and hm.user_id=p_target_user for update;
  if not found then raise exception 'The new admin must already belong to this household.'; end if;
  if lower(btrim(coalesce(p_confirm_name,''))) <> lower(btrim(coalesce(v_target_name,''))) then
    raise exception 'The confirmation name does not match the selected member.';
  end if;
  update public.household_members set role='member' where household_id=v_household and user_id=v_actor and role='admin';
  update public.household_members set role='admin' where household_id=v_household and user_id=p_target_user;
  insert into public.household_audit_log(household_id,actor_user_id,target_user_id,action,details)
    values(v_household,v_actor,p_target_user,'admin_transferred',jsonb_build_object('display_name',v_target_name));
  return jsonb_build_object('transferred',true,'household_id',v_household);
end;
$$;

-- The public RPC only delegates to the private SECURITY DEFINER helper.
-- It does not need SECURITY DEFINER itself.
create or replace function public.account_access_allowed()
returns boolean language sql stable security invoker set search_path=''
as $$ select private.account_is_active(); $$;
revoke all on function public.account_access_allowed() from public, anon;
grant execute on function public.account_access_allowed() to authenticated;
