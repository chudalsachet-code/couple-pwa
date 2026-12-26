-- BEST-EFFORT ROLLBACK for 20261225073320_enforce_suspended_account_access.sql
-- Written 2026-12-26 from the migration source; NOT tested against production.
-- WARNING: this removes the suspended-account guard. A suspended account's
-- existing JWT would work again until it expires. Only run if the guard
-- itself is breaking the app, in reverse migration order (roll back
-- 20261225115814 and 20261225224551 first — they reference these functions),
-- and tell Muse first.

do $$
declare
  t record;
begin
  for t in
    select n.nspname, c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r','p')
  loop
    execute format('drop policy if exists account_active_guard on %I.%I', t.nspname, t.relname);
    execute format('drop trigger if exists reject_suspended_account_write on %I.%I', t.nspname, t.relname);
  end loop;
end;
$$;

drop function if exists private.reject_suspended_account_write();
drop function if exists public.account_access_allowed();
drop function if exists private.account_is_active();
-- The private schema itself is kept; later migrations use it.
