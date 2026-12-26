-- Harden AI rate limits: limits become server policy, not caller input.
--
-- Before this migration, any signed-in user could call the quota RPCs
-- directly with a tiny p_window_seconds (e.g. 10) and reset their own
-- quota bucket early, bypassing the 15/minute and 6/hour limits that
-- the Gemini Edge Function intends to enforce.
--
-- This migration keeps the exact same function signatures, so the
-- deployed dynamic-processor Edge Function keeps working unchanged.
-- The p_limit / p_window_seconds parameters are now ignored; the
-- limits below are the only ones that exist. The intent RPC also
-- only accepts the one intent the app actually uses.
--
-- Safe to run once in the Supabase SQL Editor. It only replaces two
-- function definitions; it does not touch any user data.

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
  -- Server-side policy. Caller-supplied p_limit/p_window_seconds are ignored.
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
grant usage on schema private to authenticated;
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
  -- Server-side policy. Caller-supplied p_limit/p_window_seconds are ignored,
  -- and only the intent the app actually uses is accepted.
  v_limit constant integer := 6;
  v_window_seconds constant integer := 3600;
  v_started timestamptz;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_intent is distinct from 'off-day-planner' then
    raise exception 'Invalid intent';
  end if;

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
grant usage on schema private to authenticated;
grant execute on function private.consume_ai_proxy_intent_rate_limit(text, integer, integer) to authenticated;
