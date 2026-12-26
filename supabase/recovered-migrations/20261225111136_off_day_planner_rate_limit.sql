-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

create table private.ai_proxy_intent_rate_limits(
  user_id uuid not null references auth.users(id) on delete cascade,
  intent text not null,
  window_started_at timestamptz not null,
  request_count integer not null check(request_count>=1),
  primary key(user_id,intent),
  check(length(intent) between 1 and 64)
);
alter table private.ai_proxy_intent_rate_limits enable row level security;
revoke all on table private.ai_proxy_intent_rate_limits from public,anon,authenticated,service_role;
create or replace function private.consume_ai_proxy_intent_rate_limit(
  p_intent text,p_limit integer,p_window_seconds integer
) returns table(allowed boolean,remaining integer,reset_at timestamptz)
language plpgsql security definer set search_path='' as $function$
declare v_user_id uuid := (select auth.uid()); v_started timestamptz; v_count integer;
begin
 if v_user_id is null then raise exception 'Authentication required'; end if;
 if p_intent is null or length(p_intent)<1 or length(p_intent)>64 then raise exception 'Invalid intent'; end if;
 if p_limit is null or p_limit<1 or p_limit>120 then raise exception 'Invalid limit'; end if;
 if p_window_seconds is null or p_window_seconds<10 or p_window_seconds>86400 then raise exception 'Invalid window'; end if;
 insert into private.ai_proxy_intent_rate_limits as existing(user_id,intent,window_started_at,request_count)
 values(v_user_id,p_intent,statement_timestamp(),1)
 on conflict(user_id,intent) do update
 set window_started_at=case when existing.window_started_at+make_interval(secs=>p_window_seconds)<=statement_timestamp() then statement_timestamp() else existing.window_started_at end,
 request_count=case when existing.window_started_at+make_interval(secs=>p_window_seconds)<=statement_timestamp() then 1 else least(existing.request_count+1,p_limit+1) end
 returning request_count,window_started_at into v_count,v_started;
 return query select v_count<=p_limit,greatest(p_limit-v_count,0),v_started+make_interval(secs=>p_window_seconds);
end;$function$;
revoke all on function private.consume_ai_proxy_intent_rate_limit(text,integer,integer) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.consume_ai_proxy_intent_rate_limit(text,integer,integer) to authenticated;
create or replace function public.consume_ai_proxy_intent_rate_limit(
 p_intent text,p_limit integer default 6,p_window_seconds integer default 3600
) returns table(allowed boolean,remaining integer,reset_at timestamptz)
language sql security invoker set search_path='' as $function$
 select * from private.consume_ai_proxy_intent_rate_limit(p_intent,p_limit,p_window_seconds);
$function$;
revoke all on function public.consume_ai_proxy_intent_rate_limit(text,integer,integer) from public,anon;
grant execute on function public.consume_ai_proxy_intent_rate_limit(text,integer,integer) to authenticated;
