-- Rate-limit password guesses against delete_my_account.
--
-- Before this migration a stolen session token could guess the account
-- password through this RPC with no limit, then delete the account.
--
-- Why the return type changes from void to text: a failed attempt has to be
-- RECORDED, but raising an exception rolls the whole transaction back,
-- including the attempt row. So a wrong password (or an active lockout) now
-- returns a status string ('bad_password' / 'rate_limited') and commits the
-- attempt, while a successful deletion returns 'deleted'. Callers that only
-- check for an error (very old cached frontend calling the RPC directly)
-- would sign out thinking the account is gone; the account is in fact
-- untouched and they can sign back in. The Edge Function and current
-- frontend interpret the status explicitly, and both also handle the old
-- void version (null data, no error = deleted) before this is applied.
--
-- Limit: 5 failed passwords in 15 minutes locks further attempts until the
-- oldest failures age out. Attempts made while locked are not recorded, so
-- the lock cannot be extended indefinitely by an attacker.
--
-- Additive and idempotent: safe to run more than once. The attempts table is
-- shared with the owner-delete re-auth check (purpose column), which is why
-- it is not tied to auth.users with a foreign key.

create schema if not exists private;

create table if not exists private.delete_account_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  purpose text not null default 'self_delete'
    check (purpose in ('self_delete', 'owner_delete')),
  attempted_at timestamptz not null default now()
);
create index if not exists delete_account_attempts_user_time_idx
  on private.delete_account_attempts (user_id, purpose, attempted_at desc);
alter table private.delete_account_attempts enable row level security;
revoke all on table private.delete_account_attempts
  from public, anon, authenticated, service_role;

-- Return type changes void -> text, so the old functions must be dropped
-- first (create or replace cannot change a return type).
drop function if exists public.delete_my_account(text);
drop function if exists private.delete_my_account(text);

create or replace function private.delete_my_account(p_password text) returns text language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := (select auth.uid());
  m record; v_others int; v_name text; v_unique boolean; v_companies text[];
  v_failures int;
begin
  if v_uid is null then raise exception 'Please sign in again'; end if;
  -- Lockout check comes before the password check, and locked attempts are
  -- not recorded (see header), so the window always drains.
  select count(*) into v_failures from private.delete_account_attempts
    where user_id = v_uid and purpose = 'self_delete'
      and attempted_at > now() - interval '15 minutes';
  if v_failures >= 5 then return 'rate_limited'; end if;
  if not exists (select 1 from auth.users u where u.id=v_uid and u.encrypted_password = extensions.crypt(coalesce(p_password,''), u.encrypted_password)) then
    insert into private.delete_account_attempts (user_id, purpose) values (v_uid, 'self_delete');
    delete from private.delete_account_attempts
      where user_id = v_uid and attempted_at < now() - interval '1 day';
    return 'bad_password';
  end if;
  -- Serialize account deletions so two app owners cannot both pass the
  -- last-owner check below at the same time. The owner-delete RPC takes
  -- the same lock.
  perform pg_advisory_xact_lock(hashtext('couple_pwa_account_deletion'));
  if exists (select 1 from public.account_approvers a where a.user_id=v_uid) and (select count(*) from public.account_approvers)=1 then
    raise exception 'The app owner account cannot be deleted while it is the only account that can approve new users';
  end if;
  for m in select household_id, display_name, role from public.household_members where user_id=v_uid loop
    perform 1 from public.households h where h.id=m.household_id for update;
    select count(*) into v_others from public.household_members x where x.household_id=m.household_id and x.user_id<>v_uid;
    if v_others = 0 then
      delete from public.reminders where household_id=m.household_id;
      delete from public.household_expenses where household_id=m.household_id;
      delete from public.shifts where household_id=m.household_id;
      delete from public.shopping_items where household_id=m.household_id;
      delete from public.app_settings where household_id=m.household_id;
      delete from public.shift_history where household_id=m.household_id;
      delete from public.households where id=m.household_id;
    else
      v_name := btrim(coalesce(m.display_name,''));
      v_unique := v_name <> '' and not exists (select 1 from public.household_members x where x.household_id=m.household_id and x.user_id<>v_uid and lower(btrim(coalesce(x.display_name,'')))=lower(v_name));
      select coalesce(array_agg(distinct lower(btrim(company))),'{}') into v_companies from public.shifts where household_id=m.household_id and owner_id=v_uid and coalesce(btrim(company),'')<>'';
      delete from public.reminders where household_id=m.household_id and created_by=v_uid;
      delete from public.household_expenses where household_id=m.household_id and created_by=v_uid;
      delete from public.shifts where household_id=m.household_id and owner_id=v_uid;
      -- pay rates only for companies nobody else still works for
      update public.app_settings s set value = s.value - array(
        select c from unnest(v_companies) c where not exists (select 1 from public.shifts z where z.household_id=m.household_id and lower(btrim(z.company))=c)
      ), updated_at=now()
      where s.household_id=m.household_id and s.key='pay_rates' and jsonb_typeof(s.value)='object';
      if v_unique then
        update public.app_settings s set value = coalesce((select jsonb_object_agg(e.key,e.value) from jsonb_each(s.value) e where lower(coalesce(e.value->>'person','')) <> lower(v_name)),'{}'::jsonb), updated_at=now()
        where s.household_id=m.household_id and s.key='pay_schedules' and jsonb_typeof(s.value)='object';
        update public.app_settings s set value = coalesce((select jsonb_agg(e) from jsonb_array_elements(s.value) e where lower(coalesce(e->>'person','')) <> lower(v_name)),'[]'::jsonb), updated_at=now()
        where s.household_id=m.household_id and s.key='ai_reminders' and jsonb_typeof(s.value)='array';
        delete from public.shift_history where household_id=m.household_id and starts_with(message, v_name || ' ');
      end if;
      if lower(coalesce(m.role,''))='admin' and not exists (select 1 from public.household_members x where x.household_id=m.household_id and x.user_id<>v_uid and lower(coalesce(x.role,''))='admin') then
        update public.household_members set role='admin' where household_id=m.household_id and user_id=(
          select x.user_id from public.household_members x where x.household_id=m.household_id and x.user_id<>v_uid order by x.created_at, x.user_id limit 1);
      end if;
    end if;
  end loop;
  delete from public.reminders where created_by=v_uid;
  delete from public.household_expenses where created_by=v_uid;
  delete from private.delete_account_attempts where user_id=v_uid;
  delete from auth.users where id=v_uid;
  return 'deleted';
end $$;

create or replace function public.delete_my_account(p_password text) returns text language sql security invoker set search_path='' as $$ select private.delete_my_account(p_password) $$;

revoke all on function private.delete_my_account(text), public.delete_my_account(text) from public, anon;
grant execute on function private.delete_my_account(text), public.delete_my_account(text) to authenticated;
