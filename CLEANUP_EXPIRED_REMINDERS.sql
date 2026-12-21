-- Automatically delete reminders 48 hours after their scheduled time.
-- Run once in Supabase SQL Editor. Requires pg_cron (already enabled in this project).
create or replace function public.delete_expired_reminders()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare deleted_count bigint;
begin
  delete from public.reminders
  where remind_at < now() - interval '48 hours';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function public.delete_expired_reminders() from public, anon, authenticated;
grant execute on function public.delete_expired_reminders() to service_role;

select cron.unschedule(jobid) from cron.job where jobname = 'couple-pwa-expired-reminder-cleanup';
select cron.schedule(
  'couple-pwa-expired-reminder-cleanup',
  '15 * * * *',
  $$select public.delete_expired_reminders();$$
);
