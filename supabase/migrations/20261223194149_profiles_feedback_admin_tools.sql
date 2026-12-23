create table public.member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null default '' check (char_length(phone) <= 30),
  birthday date,
  job_title text not null default '' check (char_length(job_title) <= 60),
  about text not null default '' check (char_length(about) <= 200),
  emergency_contact text not null default '' check (char_length(emergency_contact) <= 100),
  last_seen_at timestamptz,
  app_version text not null default '' check (char_length(app_version) <= 30),
  updated_at timestamptz not null default now()
);
create table public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('idea','problem','other')),
  message text not null check (char_length(message) between 3 and 1000),
  status text not null default 'new' check (status in ('new','planned','done')),
  created_at timestamptz not null default now()
);
create table public.app_announcements (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 3 and 300),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create table public.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null,
  source text not null default '',
  app_version text not null default '',
  created_at timestamptz not null default now()
);
create index app_feedback_user_idx on public.app_feedback(user_id);
create index app_errors_user_idx on public.app_errors(user_id, created_at);
-- No policies: these tables are reached only through the checked functions below.
alter table public.member_profiles enable row level security;
alter table public.app_feedback enable row level security;
alter table public.app_announcements enable row level security;
alter table public.app_errors enable row level security;
revoke all on public.member_profiles, public.app_feedback, public.app_announcements, public.app_errors from anon, authenticated;

create or replace function private.require_user() returns uuid language plpgsql stable security definer set search_path='' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'Please sign in again'; end if;
  return v;
end $$;

create or replace function private.household_profiles() returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user(); h uuid;
begin
  select household_id into h from public.household_members where user_id=v order by created_at limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',m.display_name,'role',m.role,'color_index',m.color_index,'joined_at',m.created_at,
    'phone',coalesce(p.phone,''),'birthday',p.birthday,'job_title',coalesce(p.job_title,''),'about',coalesce(p.about,''),
    'emergency_contact',coalesce(p.emergency_contact,'')) order by m.color_index)
    from public.household_members m left join public.member_profiles p on p.user_id=m.user_id where m.household_id=h),'[]');
end $$;

create or replace function private.save_my_profile(p_phone text, p_birthday date, p_job text, p_about text, p_emergency text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  if p_birthday is not null and (p_birthday > current_date or p_birthday < date '1900-01-01') then raise exception 'Please check the birthday'; end if;
  insert into public.member_profiles(user_id,phone,birthday,job_title,about,emergency_contact)
  values(v,btrim(coalesce(p_phone,'')),p_birthday,btrim(coalesce(p_job,'')),btrim(coalesce(p_about,'')),btrim(coalesce(p_emergency,'')))
  on conflict(user_id) do update set phone=excluded.phone, birthday=excluded.birthday, job_title=excluded.job_title, about=excluded.about, emergency_contact=excluded.emergency_contact, updated_at=now();
end $$;

-- Names identify people across shifts, pay and expenses, so a rename updates them together.
create or replace function private.rename_me(p_name text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user(); h uuid; old text; n text := btrim(coalesce(p_name,''));
begin
  if char_length(n) < 1 or char_length(n) > 40 or n ~ '[|<>]' then raise exception 'Use a name of 1 to 40 characters, without | < >'; end if;
  if lower(n) in ('both','everyone','member') then raise exception 'Please choose a different name'; end if;
  select household_id, btrim(coalesce(display_name,'')) into h, old from public.household_members where user_id=v order by created_at limit 1;
  if h is null then raise exception 'No household found'; end if;
  perform 1 from public.households x where x.id=h for update;
  if exists (select 1 from public.household_members m where m.household_id=h and m.user_id<>v and lower(btrim(coalesce(m.display_name,'')))=lower(n)) then
    raise exception 'Someone in your household already uses that name';
  end if;
  update public.household_members set display_name=n where user_id=v and household_id=h;
  update public.shifts set person=n where household_id=h and owner_id=v;
  if old <> '' and not exists (select 1 from public.household_members m where m.household_id=h and m.user_id<>v and lower(btrim(coalesce(m.display_name,'')))=lower(old)) then
    update public.household_expenses set paid_by=n where household_id=h and paid_by=old;
    update public.reminders set for_person=n where household_id=h and for_person=old;
    update public.app_settings s set value = coalesce((select jsonb_object_agg(
        case when lower(coalesce(e.value->>'person',''))=lower(old) then lower(n) || substr(e.key, strpos(e.key,'|')) else e.key end,
        case when lower(coalesce(e.value->>'person',''))=lower(old) then jsonb_set(e.value,'{person}',to_jsonb(n)) else e.value end) from jsonb_each(s.value) e),'{}'::jsonb), updated_at=now()
      where s.household_id=h and s.key='pay_schedules' and jsonb_typeof(s.value)='object';
    update public.app_settings s set value = coalesce((select jsonb_agg(case when lower(coalesce(e->>'person',''))=lower(old) then jsonb_set(e,'{person}',to_jsonb(n)) else e end) from jsonb_array_elements(s.value) e),'[]'::jsonb), updated_at=now()
      where s.household_id=h and s.key='ai_reminders' and jsonb_typeof(s.value)='array';
  end if;
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) || jsonb_build_object('name',n,'display_name',n) where id=v;
end $$;

create or replace function private.set_my_color(p_index int) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  if p_index is null or p_index < 0 or p_index > 7 then raise exception 'Unknown colour'; end if;
  update public.household_members set color_index=p_index where user_id=v;
exception when unique_violation then raise exception 'Someone else already has that colour';
end $$;

create or replace function private.touch_presence(p_version text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  insert into public.member_profiles(user_id,last_seen_at,app_version) values(v,now(),left(coalesce(p_version,''),30))
  on conflict(user_id) do update set last_seen_at=now(), app_version=excluded.app_version;
end $$;

create or replace function private.send_feedback(p_kind text, p_message text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  if (select count(*) from public.app_feedback where user_id=v and created_at > now() - interval '1 day') >= 10 then raise exception 'You have sent a lot of feedback today. Please try again tomorrow'; end if;
  insert into public.app_feedback(user_id,kind,message) values(v,p_kind,btrim(p_message));
end $$;

create or replace function private.report_error(p_message text, p_source text, p_version text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  delete from public.app_errors where created_at < now() - interval '30 days';
  if coalesce(btrim(p_message),'')='' or (select count(*) from public.app_errors where user_id=v and created_at > now() - interval '1 day') >= 20 then return; end if;
  insert into public.app_errors(user_id,message,source,app_version) values(v,left(p_message,300),left(coalesce(p_source,''),120),left(coalesce(p_version,''),30));
end $$;

create or replace function private.active_announcement() returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_user();
begin
  return (select jsonb_build_object('id',a.id,'message',a.message,'created_at',a.created_at) from public.app_announcements a where a.ended_at is null order by a.created_at desc limit 1);
end $$;

create or replace function private.owner_insights() returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_owner();
begin
  return (
    with seen as (
      select u.id as user_id, greatest(u.last_sign_in_at, p.last_seen_at,
        (select max(greatest(s.updated_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id=u.id)) as at
      from auth.users u left join public.member_profiles p on p.user_id=u.id
    )
    select jsonb_build_object(
      'active', jsonb_build_object('today', count(*) filter (where at > now() - interval '1 day'), 'week', count(*) filter (where at > now() - interval '7 days'), 'month', count(*) filter (where at > now() - interval '30 days')),
      'last_seen', coalesce(jsonb_object_agg(user_id, at),'{}'),
      'households', coalesce((select jsonb_agg(x order by x->>'created_at') from (
        select jsonb_build_object('id',h.id,'name',h.name,'created_at',h.created_at,
          'members',(select count(*) from public.household_members m where m.household_id=h.id),
          'active_week',(select count(*) from public.household_members m join seen s on s.user_id=m.user_id where m.household_id=h.id and s.at > now() - interval '7 days'),
          'people',(select coalesce(jsonb_agg(jsonb_build_object('name',m.display_name,'role',m.role,'color_index',m.color_index,'last_seen',s.at) order by m.color_index),'[]') from public.household_members m join seen s on s.user_id=m.user_id where m.household_id=h.id),
          'shifts_30d',(select count(*) from public.shifts t where t.household_id=h.id and t.created_at > now() - interval '30 days')) as x
        from public.households h) hh),'[]'),
      'signups', (select jsonb_agg(jsonb_build_object('week',w,'count',(select count(*) from auth.users u where u.created_at >= w and u.created_at < w + interval '7 days')) order by w)
        from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w),
      'features', jsonb_build_array(
        jsonb_build_object('name','Roster','households',(select count(distinct household_id) from public.shifts where created_at > now() - interval '30 days')),
        jsonb_build_object('name','Expenses','households',(select count(distinct household_id) from public.household_expenses where created_at > now() - interval '30 days')),
        jsonb_build_object('name','Shopping','households',(select count(distinct household_id) from public.shopping_items where created_at > now() - interval '30 days')),
        jsonb_build_object('name','Reminders','households',(select count(distinct household_id) from public.reminders where created_at > now() - interval '30 days')),
        jsonb_build_object('name','Household chat','households',(select count(distinct household_id) from public.household_chat_messages)),
        jsonb_build_object('name','Alerts on','households',(select count(distinct household_id) from public.push_subscriptions))),
      'versions', coalesce((select jsonb_object_agg(app_version,n) from (select app_version, count(*) n from public.member_profiles where app_version<>'' group by app_version) q),'{}'),
      'feedback', coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'kind',f.kind,'message',f.message,'status',f.status,'created_at',f.created_at,'email',u.email) order by (f.status='done'), f.created_at desc)
        from (select * from public.app_feedback order by (status='done'), created_at desc limit 100) f join auth.users u on u.id=f.user_id),'[]'),
      'errors', coalesce((select jsonb_agg(e order by e->>'last' desc) from (
        select jsonb_build_object('message',message,'source',source,'count',count(*),'people',count(distinct user_id),'last',max(created_at),'version',max(app_version)) e
        from public.app_errors group by message,source order by max(created_at) desc limit 50) q),'[]'),
      'announcements', coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'message',a.message,'created_at',a.created_at,'ended_at',a.ended_at) order by a.created_at desc) from (select * from public.app_announcements order by created_at desc limit 10) a),'[]')
    ) from seen);
end $$;

create or replace function private.owner_announce(p_message text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_owner();
begin
  update public.app_announcements set ended_at=now() where ended_at is null;
  if btrim(coalesce(p_message,''))<>'' then insert into public.app_announcements(message) values(btrim(p_message)); end if;
end $$;
create or replace function private.owner_feedback_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_owner();
begin update public.app_feedback set status=p_status where id=p_id; end $$;
create or replace function private.owner_clear_errors() returns void language plpgsql security definer set search_path='' as $$
declare v uuid := private.require_owner();
begin delete from public.app_errors where true; end $$;

create or replace function public.household_profiles() returns jsonb language sql set search_path='' as $$ select private.household_profiles() $$;
create or replace function public.save_my_profile(p_phone text, p_birthday date, p_job text, p_about text, p_emergency text) returns void language sql set search_path='' as $$ select private.save_my_profile(p_phone,p_birthday,p_job,p_about,p_emergency) $$;
create or replace function public.rename_me(p_name text) returns void language sql set search_path='' as $$ select private.rename_me(p_name) $$;
create or replace function public.set_my_color(p_index int) returns void language sql set search_path='' as $$ select private.set_my_color(p_index) $$;
create or replace function public.touch_presence(p_version text) returns void language sql set search_path='' as $$ select private.touch_presence(p_version) $$;
create or replace function public.send_feedback(p_kind text, p_message text) returns void language sql set search_path='' as $$ select private.send_feedback(p_kind,p_message) $$;
create or replace function public.report_error(p_message text, p_source text, p_version text) returns void language sql set search_path='' as $$ select private.report_error(p_message,p_source,p_version) $$;
create or replace function public.active_announcement() returns jsonb language sql set search_path='' as $$ select private.active_announcement() $$;
create or replace function public.owner_insights() returns jsonb language sql set search_path='' as $$ select private.owner_insights() $$;
create or replace function public.owner_announce(p_message text) returns void language sql set search_path='' as $$ select private.owner_announce(p_message) $$;
create or replace function public.owner_feedback_status(p_id uuid, p_status text) returns void language sql set search_path='' as $$ select private.owner_feedback_status(p_id,p_status) $$;
create or replace function public.owner_clear_errors() returns void language sql set search_path='' as $$ select private.owner_clear_errors() $$;

revoke all on function private.require_user() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['household_profiles()','save_my_profile(text,date,text,text,text)','rename_me(text)','set_my_color(int)','touch_presence(text)','send_feedback(text,text)','report_error(text,text,text)','active_announcement()','owner_insights()','owner_announce(text)','owner_feedback_status(uuid,text)','owner_clear_errors()'] loop
    execute format('revoke all on function private.%s, public.%s from public, anon', f, f);
    execute format('grant execute on function private.%s, public.%s to authenticated', f, f);
  end loop;
end $$;
