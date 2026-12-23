-- Remove the database-backed AI quota. This also removes the small per-user counter table.
-- Obtain explicit owner approval before setting the guard; a rollback restores the Edge Function's
-- prior per-isolate best-effort rate limiter only if the matching Edge Function source is also reverted.

do $guard$
begin
  if current_setting('app.allow_destructive_rollback', true) is distinct from 'true' then
    raise exception
      'Refusing AI rate-limit rollback. Obtain explicit owner approval, then set app.allow_destructive_rollback=true in this session.';
  end if;
end;
$guard$;

drop function if exists public.consume_ai_proxy_rate_limit(integer, integer);
drop function if exists private.consume_ai_proxy_rate_limit(integer, integer);
drop table if exists private.ai_proxy_rate_limits;
