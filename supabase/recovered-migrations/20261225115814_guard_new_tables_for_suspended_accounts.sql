-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Extend the suspended-account guard (20261225073320) to tables created after it ran.
do $$
declare t text;
begin
  foreach t in array array['weekly_briefing_optouts','weekly_briefing_log','household_audit_log','app_activity_log'] loop
    execute format('drop policy if exists account_active_guard on public.%I', t);
    execute format('create policy account_active_guard on public.%I as restrictive for all to authenticated using (private.account_is_active()) with check (private.account_is_active())', t);
  end loop;
end;
$$;

-- Only the opt-out table accepts writes from signed-in users. The logs are written by
-- server-side code, including during account deletion, so they get no write trigger.
drop trigger if exists reject_suspended_account_write on public.weekly_briefing_optouts;
create trigger reject_suspended_account_write before insert or update on public.weekly_briefing_optouts
  for each row execute function private.reject_suspended_account_write();
