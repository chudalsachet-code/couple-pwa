-- Owner 'Delete account' failed on a foreign key for anyone with records.
create or replace function public.owner_delete_user(
  p_target uuid,
  p_confirm_email text,
  p_password text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_failures int;
  v_target_email text;
begin
  if v_actor is null then return 'not_signed_in'; end if;
  -- Owner check before the password check: non-owners get no password oracle.
  if not exists (select 1 from public.account_approvers a where a.user_id = v_actor) then
    return 'not_owner';
  end if;
  if p_target is null then return 'not_found'; end if;
  if p_target = v_actor then return 'self_delete'; end if;

  select count(*) into v_failures from private.delete_account_attempts
    where user_id = v_actor and purpose = 'owner_delete'
      and attempted_at > now() - interval '15 minutes';
  if v_failures >= 5 then return 'rate_limited'; end if;
  if not exists (select 1 from auth.users u where u.id = v_actor
      and u.encrypted_password = extensions.crypt(coalesce(p_password, ''), u.encrypted_password)) then
    insert into private.delete_account_attempts (user_id, purpose) values (v_actor, 'owner_delete');
    delete from private.delete_account_attempts
      where user_id = v_actor and attempted_at < now() - interval '1 day';
    return 'bad_password';
  end if;

  -- Serialize with every other account deletion (self or owner) so the
  -- last-owner checks below cannot race another deletion.
  perform pg_advisory_xact_lock(hashtext('couple_pwa_account_deletion'));

  -- Re-check after the lock: the caller may have been deleted/demoted while
  -- waiting for it.
  if not exists (select 1 from public.account_approvers a where a.user_id = v_actor) then
    return 'not_owner';
  end if;

  -- Lock approver rows (stable order) and the target's household rows.
  -- Household row locks also serialize against ownership transfers, which
  -- lock the household row before changing roles.
  perform 1 from public.account_approvers order by user_id for update;
  perform 1 from public.households h
    where h.id in (select hm.household_id from public.household_members hm where hm.user_id = p_target)
    order by h.id for update;

  select u.email into v_target_email from auth.users u where u.id = p_target for update;
  if not found or v_target_email is null then return 'not_found'; end if;
  if lower(btrim(v_target_email)) <> lower(btrim(coalesce(p_confirm_email, ''))) then
    return 'email_mismatch';
  end if;

  if exists (select 1 from public.account_approvers a where a.user_id = p_target)
     and (select count(*) from public.account_approvers) <= 1 then
    return 'last_app_owner';
  end if;

  if exists (
    select 1 from public.household_members hm
    where hm.user_id = p_target and lower(coalesce(hm.role, '')) = 'admin'
      and (select count(*) from public.household_members x
           where x.household_id = hm.household_id
             and lower(coalesce(x.role, '')) = 'admin') <= 1
  ) then
    return 'sole_household_owner';
  end if;

  -- Audit in the same transaction as the deletion (metadata only), when the
  -- activity log table exists.
  if to_regclass('public.app_activity_log') is not null then
    insert into public.app_activity_log (actor_user_id, target_user_id, entity, action, record_id)
    values (v_actor, p_target, 'auth.users', 'account_deleted', p_target::text);
  end if;

  -- These references have no ON DELETE CASCADE and blocked the deletion for
  -- anyone who had added a reminder or an expense. Same clean-up as delete_my_account.
  delete from public.reminders where created_by = p_target;
  delete from public.household_expenses where created_by = p_target;
  delete from public.shifts where owner_id = p_target;
  delete from private.delete_account_attempts where user_id = p_target;
  delete from auth.users where id = p_target;
  return 'deleted';
end;
$$;
