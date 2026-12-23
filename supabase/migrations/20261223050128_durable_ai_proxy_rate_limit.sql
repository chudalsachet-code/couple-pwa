-- Shared per-user AI request quota for the Gemini Edge Function.
-- The caller's verified auth.uid() is the only user identifier accepted by the private implementation.

create table private.ai_proxy_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 1)
);

alter table private.ai_proxy_rate_limits enable row level security;
revoke all on table private.ai_proxy_rate_limits from public, anon, authenticated, service_role;

create or replace function private.consume_ai_proxy_rate_limit(
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_window_started_at timestamptz;
  v_request_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 120 then
    raise exception 'Invalid AI request limit';
  end if;

  if p_window_seconds is null or p_window_seconds < 10 or p_window_seconds > 3600 then
    raise exception 'Invalid AI rate-limit window';
  end if;

  insert into private.ai_proxy_rate_limits as existing (
    user_id, window_started_at, request_count
  )
  values (v_user_id, statement_timestamp(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when existing.window_started_at + make_interval(secs => p_window_seconds) <= statement_timestamp()
        then statement_timestamp()
      else existing.window_started_at
    end,
    request_count = case
      when existing.window_started_at + make_interval(secs => p_window_seconds) <= statement_timestamp()
        then 1
      else least(existing.request_count + 1, p_limit + 1)
    end
  returning request_count, window_started_at
  into v_request_count, v_window_started_at;

  return query
  select
    v_request_count <= p_limit,
    greatest(p_limit - v_request_count, 0),
    v_window_started_at + make_interval(secs => p_window_seconds);
end;
$function$;

revoke all on function private.consume_ai_proxy_rate_limit(integer, integer) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.consume_ai_proxy_rate_limit(integer, integer) to authenticated;

-- Expose only a caller-bound SECURITY INVOKER wrapper through the public Data API.
create or replace function public.consume_ai_proxy_rate_limit(
  p_limit integer default 15,
  p_window_seconds integer default 60
)
returns table(allowed boolean, remaining integer, reset_at timestamptz)
language sql
security invoker
set search_path = ''
as $function$
  select * from private.consume_ai_proxy_rate_limit(p_limit, p_window_seconds);
$function$;

revoke all on function public.consume_ai_proxy_rate_limit(integer, integer) from public, anon;
grant execute on function public.consume_ai_proxy_rate_limit(integer, integer) to authenticated;
