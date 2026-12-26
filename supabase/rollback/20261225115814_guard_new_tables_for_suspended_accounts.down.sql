-- BEST-EFFORT ROLLBACK for 20261225115814_guard_new_tables_for_suspended_accounts.sql
-- Written 2026-12-26 from the migration source; NOT tested against production.
-- WARNING: removes the suspended-account guard from these four tables only.
-- Only run as part of rolling back 20261225073320, in reverse order.
do $$
declare t text;
begin
  foreach t in array array['weekly_briefing_optouts','weekly_briefing_log','household_audit_log','app_activity_log'] loop
    execute format('drop policy if exists account_active_guard on public.%I', t);
  end loop;
end;
$$;
drop trigger if exists reject_suspended_account_write on public.weekly_briefing_optouts;
