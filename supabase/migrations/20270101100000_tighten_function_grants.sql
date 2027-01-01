-- Trigger functions are run by their triggers, never called directly, so no
-- API role needs EXECUTE. TRUNCATE skips row security, so no app role keeps it.
revoke execute on function public.enforce_own_behalf_expense() from public, anon, authenticated;
revoke execute on function public.enforce_own_behalf_recurring() from public, anon, authenticated;
revoke execute on function public.enforce_own_reminder() from public, anon, authenticated;
revoke truncate on public.weekly_briefing_optouts from anon, authenticated;
