-- Stops the automatic cleanup. Messages already deleted are not restored.
select cron.unschedule('couple-pwa-chat-cleanup');
