-- Harden the AI quota RPCs: the limit and window are server policy, not caller
-- input. Previously any signed-in user could call these RPCs directly with a
-- tiny window (e.g. 10 seconds) to reset their bucket early, or a huge limit,
-- making the Edge Function's 15/minute and 6/hour limits advisory.
--
-- Signatures are preserved exactly, so the deployed gemini-proxy
-- (dynamic-processor) keeps working unchanged: its p_limit/p_window_seconds
-- arguments are now ignored in favour of the hard-coded server values, and
-- p_intent is allow-listed. Apply this migration on its own; do not bulk-push.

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
  -- Server policy. Caller-supplied p_limit / p_window_seconds are ignored.
  v_limit constant integer := 15;
  v_window_seconds constant integer := 60;
  v_window_started_at timestamptz;
  v_request_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into private.ai_proxy_rate_limits as existing (
    user_id, window_started_at, request_count
  )
  values (v_user_id, statement_timestamp(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when existing.window_started_at + make_interval(secs => v_window_seconds) <= statement_timestamp()
        then statement_timestamp()
      else existing.window_started_at
    end,
    request_count = case
      when existing.window_started_at + make_interval(secs => v_window_seconds) <= statement_timestamp()
        then 1
      else least(existing.request_count + 1, v_limit + 1)
    end
  returning request_count, window_started_at
  into v_request_count, v_window_started_at;

  return query
  select
    v_request_count <= v_limit,
    greatest(v_limit - v_request_count, 0),
    v_window_started_at + make_interval(secs => v_window_seconds);
end;
$function$;

revoke all on function private.consume_ai_proxy_rate_limit(integer, integer) from public, anon;
grant execute on function private.consume_ai_proxy_rate_limit(integer, integer) to authenticated;

create or replace function private.consume_ai_proxy_intent_rate_limit(
  p_intent text,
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
  -- Server policy per intent. Caller-supplied p_limit / p_window_seconds are
  -- ignored, and unknown intents are rejected instead of creating new buckets.
  v_limit integer;
  v_window_seconds integer;
  v_started timestamptz;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  case p_intent
    when 'off-day-planner' then
      v_limit := 6;
      v_window_seconds := 3600;
    else
      raise exception 'Invalid intent';
  end case;

  insert into private.ai_proxy_intent_rate_limits as existing (
    user_id, intent, window_started_at, request_count
  )
  values (v_user_id, p_intent, statement_timestamp(), 1)
  on conflict (user_id, intent) do update
  set
    window_started_at = case
      when existing.window_started_at + make_interval(secs => v_window_seconds) <= statement_timestamp()
        then statement_timestamp()
      else existing.window_started_at
    end,
    request_count = case
      when existing.window_started_at + make_interval(secs => v_window_seconds) <= statement_timestamp()
        then 1
      else least(existing.request_count + 1, v_limit + 1)
    end
  returning request_count, window_started_at
  into v_count, v_started;

  return query
  select
    v_count <= v_limit,
    greatest(v_limit - v_count, 0),
    v_started + make_interval(secs => v_window_seconds);
end;
$function$;

revoke all on function private.consume_ai_proxy_intent_rate_limit(text, integer, integer) from public, anon;
grant execute on function private.consume_ai_proxy_intent_rate_limit(text, integer, integer) to authenticated;

-- The public SECURITY INVOKER wrappers keep their existing signatures/defaults;
-- they now forward to implementations that ignore the caller's numbers.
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

create or replace function public.consume_ai_proxy_intent_rate_limit(
  p_intent text,
  p_limit integer default 6,
  p_window_seconds integer default 3600
)
returns table(allowed boolean, remaining integer, reset_at timestamptz)
language sql
security invoker
set search_path = ''
as $function$
  select * from private.consume_ai_proxy_intent_rate_limit(p_intent, p_limit, p_window_seconds);
$function$;

revoke all on function public.consume_ai_proxy_intent_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_ai_proxy_intent_rate_limit(text, integer, integer) to authenticated;
