-- Rollback for 20261226230000_delete_my_account_rate_limit.sql
-- Restores the previous void delete_my_account (no password rate limit).
-- The Edge Function and frontend handle both versions, so they do not need
-- to change. Only run this if the rate limit causes a problem.
--
-- private.delete_account_attempts is deliberately left in place: the
-- owner-delete re-auth RPC (20261226230100) shares it, and dropping it here
-- would break that function. After rolling that migration back too, the
-- table can be removed with:
--   drop table if exists private.delete_account_attempts;

drop function if exists public.delete_my_account(text);
drop function if exists private.delete_my_account(text);

create or replace function private.delete_my_account(p_password text) returns void language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := (select auth.uid());
  m record; v_others int; v_name text; v_unique boolean; v_companies text[];
begin
  if v_uid is null then raise exception 'Please sign in again'; end if;
  if not exists (select 1 from auth.users u where u.id=v_uid and u.encrypted_password = extensions.crypt(coalesce(p_password,''), u.encrypted_password)) then
    raise exception 'That password is not correct';
  end if;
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
  delete from auth.users where id=v_uid;
end $$;

create or replace function public.delete_my_account(p_password text) returns void language sql security invoker set search_path='' as $$ select private.delete_my_account(p_password) $$;

revoke all on function private.delete_my_account(text), public.delete_my_account(text) from public, anon;
grant execute on function private.delete_my_account(text), public.delete_my_account(text) to authenticated;
