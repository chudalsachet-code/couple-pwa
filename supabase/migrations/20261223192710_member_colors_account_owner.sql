-- Reserved colour per household member (0-7)
alter table public.household_members add column if not exists color_index smallint check (color_index between 0 and 7);
with ranked as (
  select household_id, user_id, row_number() over (partition by household_id order by (lower(coalesce(role,''))='admin') desc, created_at, user_id) - 1 as n
  from public.household_members
)
update public.household_members m set color_index = r.n from ranked r
where m.household_id=r.household_id and m.user_id=r.user_id and r.n < 8 and m.color_index is null;
create unique index if not exists household_members_color_key on public.household_members(household_id, color_index);

create or replace function private.assign_member_color() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.households h where h.id=new.household_id for update;
  select min(i)::smallint into new.color_index from generate_series(0,7) i
  where not exists (select 1 from public.household_members m where m.household_id=new.household_id and m.color_index=i);
  return new;
end $$;
revoke all on function private.assign_member_color() from public, anon, authenticated;
drop trigger if exists assign_member_color_trigger on public.household_members;
create trigger assign_member_color_trigger before insert on public.household_members for each row execute function private.assign_member_color();

-- Delete the signed-in user's own account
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

-- App owner (account approver) tools
create or replace function private.require_owner() returns uuid language plpgsql stable security definer set search_path='' as $$
declare v uuid := (select auth.uid());
begin
  if v is null or not exists (select 1 from public.account_approvers a where a.user_id=v) then raise exception 'Only the app owner can do this'; end if;
  return v;
end $$;

create or replace function private.owner_overview() returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid := private.require_owner();
begin
  return jsonb_build_object(
    'generated_at', now(),
    'counts', jsonb_build_object(
      'accounts', (select count(*) from auth.users),
      'households', (select count(*) from public.households),
      'pending', (select count(*) from public.account_signup_requests where status='pending'),
      'shifts', (select count(*) from public.shifts),
      'expenses', (select count(*) from public.household_expenses),
      'shopping', (select count(*) from public.shopping_items),
      'reminders_waiting', (select count(*) from public.reminders where push_sent_at is null and remind_at > now()),
      'chat_messages', (select count(*) from public.household_chat_messages),
      'devices_with_alerts', (select count(*) from public.push_subscriptions),
      'ai_requests_last_hour', (select coalesce(sum(request_count),0) from private.ai_proxy_rate_limits where window_started_at > now() - interval '1 hour')
    ),
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id',r.user_id,'name',r.display_name,'email',r.email,'household',r.household_name,'created_at',r.created_at) order by r.created_at) from public.account_signup_requests r where r.status='pending'),'[]'),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id',u.id,'email',u.email,'name',coalesce(hm.display_name, u.raw_user_meta_data->>'name'),
        'household',h.name,'role',hm.role,'created_at',u.created_at,'last_sign_in_at',u.last_sign_in_at,
        'confirmed', u.email_confirmed_at is not null,
        'suspended', u.banned_until is not null and u.banned_until > now(),
        'owner', exists (select 1 from public.account_approvers a where a.user_id=u.id),
        'status', coalesce(sr.status,'approved')) order by u.created_at)
      from auth.users u
      left join lateral (select * from public.household_members x where x.user_id=u.id order by x.created_at limit 1) hm on true
      left join public.households h on h.id=hm.household_id
      left join public.account_signup_requests sr on sr.user_id=u.id),'[]'),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'household',h.name,'created_at',i.created_at,'expires_at',i.expires_at) order by i.created_at desc)
      from public.household_invites i join public.households h on h.id=i.household_id
      where i.revoked_at is null and i.expires_at > now() and i.use_count < i.max_uses),'[]'),
    'push', jsonb_build_object(
      'reminders', coalesce((select jsonb_object_agg(status,n) from (select status, count(*) n from public.reminder_push_deliveries where created_at > now() - interval '7 days' group by status) a),'{}'),
      'chat', coalesce((select jsonb_object_agg(status,n) from (select status, count(*) n from public.household_chat_push_deliveries where created_at > now() - interval '7 days' group by status) b),'{}'),
      'errors', coalesce((select jsonb_agg(jsonb_build_object('at',e.updated_at,'error',left(e.last_error,160))) from (
          select updated_at,last_error from public.reminder_push_deliveries where last_error is not null
          union all select updated_at,last_error from public.household_chat_push_deliveries where last_error is not null
          order by updated_at desc limit 5) e),'[]')),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('name',j.jobname,'schedule',j.schedule,'active',j.active,'last_status',d.status,'last_run',d.start_time) order by j.jobname)
      from cron.job j left join lateral (select status,start_time from cron.job_run_details r where r.jobid=j.jobid order by r.runid desc limit 1) d on true),'[]')
  );
end $$;

create or replace function private.owner_set_suspended(p_user uuid, p_suspended boolean) returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid := private.require_owner();
begin
  if exists (select 1 from public.account_approvers a where a.user_id=p_user) then raise exception 'An owner account cannot be suspended'; end if;
  update auth.users set banned_until = case when p_suspended then now() + interval '100 years' else null end where id=p_user;
  if not found then raise exception 'Account not found'; end if;
  if p_suspended then
    delete from auth.sessions where user_id=p_user;
    delete from public.push_subscriptions where user_id=p_user;
  end if;
end $$;

create or replace function private.owner_revoke_invite(p_invite uuid) returns void language plpgsql security definer set search_path='' as $$
declare v_uid uuid := private.require_owner();
begin
  update public.household_invites set revoked_at=now() where id=p_invite and revoked_at is null;
end $$;

create or replace function public.delete_my_account(p_password text) returns void language sql security invoker set search_path='' as $$ select private.delete_my_account(p_password) $$;
create or replace function public.owner_overview() returns jsonb language sql security invoker set search_path='' as $$ select private.owner_overview() $$;
create or replace function public.owner_set_suspended(p_user uuid, p_suspended boolean) returns void language sql security invoker set search_path='' as $$ select private.owner_set_suspended(p_user,p_suspended) $$;
create or replace function public.owner_revoke_invite(p_invite uuid) returns void language sql security invoker set search_path='' as $$ select private.owner_revoke_invite(p_invite) $$;

revoke all on function private.require_owner(), private.delete_my_account(text), private.owner_overview(), private.owner_set_suspended(uuid,boolean), private.owner_revoke_invite(uuid),
  public.delete_my_account(text), public.owner_overview(), public.owner_set_suspended(uuid,boolean), public.owner_revoke_invite(uuid) from public, anon;
revoke all on function private.require_owner() from authenticated;
grant execute on function private.delete_my_account(text), private.owner_overview(), private.owner_set_suspended(uuid,boolean), private.owner_revoke_invite(uuid),
  public.delete_my_account(text), public.owner_overview(), public.owner_set_suspended(uuid,boolean), public.owner_revoke_invite(uuid) to authenticated;
