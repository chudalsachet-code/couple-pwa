-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Block suspended accounts at both the RLS and table-write layers.
-- Auth bans do not instantly invalidate already-issued access JWTs.
create schema if not exists private;

create or replace function private.account_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;

revoke all on function private.account_is_active() from public, anon;
grant execute on function private.account_is_active() to authenticated;

create or replace function public.account_access_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.account_is_active();
$$;

revoke all on function public.account_access_allowed() from public, anon;
grant execute on function public.account_access_allowed() to authenticated;

create or replace function private.reject_suspended_account_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Service-role/background operations have no end-user auth.uid() and remain unaffected.
  if (select auth.uid()) is not null and not private.account_is_active() then
    raise exception 'ACCOUNT_SUSPENDED: This account is suspended. Contact the app owner.'
      using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function private.reject_suspended_account_write() from public, anon, authenticated;

do $$
declare
  t record;
begin
  -- Restrictive policies layer on top of existing household/ownership policies.
  for t in
    select n.nspname, c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r','p')
      and c.relrowsecurity
  loop
    execute format('drop policy if exists account_active_guard on %I.%I', t.nspname, t.relname);
    execute format(
      'create policy account_active_guard on %I.%I as restrictive for all to authenticated using (private.account_is_active()) with check (private.account_is_active())',
      t.nspname, t.relname
    );
    execute format('drop trigger if exists reject_suspended_account_write on %I.%I', t.nspname, t.relname);
    execute format(
      'create trigger reject_suspended_account_write before insert or update or delete on %I.%I for each row execute function private.reject_suspended_account_write()',
      t.nspname, t.relname
    );
  end loop;
end;
$$;

