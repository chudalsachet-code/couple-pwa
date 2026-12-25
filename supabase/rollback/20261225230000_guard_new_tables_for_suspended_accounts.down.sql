drop trigger if exists reject_suspended_account_write on public.weekly_briefing_optouts;
drop policy if exists account_active_guard on public.weekly_briefing_optouts;
drop policy if exists account_active_guard on public.weekly_briefing_log;
drop policy if exists account_active_guard on public.household_audit_log;
drop policy if exists account_active_guard on public.app_activity_log;
