-- Stops the schedule. Opt-out choices and the send log are kept.
select cron.unschedule('couple-pwa-weekly-briefing') where exists (select 1 from cron.job where jobname = 'couple-pwa-weekly-briefing');
