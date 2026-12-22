-- Household chat keeps 48 hours of messages. Push delivery rows cascade.
select cron.schedule(
  'couple-pwa-chat-cleanup',
  '*/15 * * * *',
  $$delete from public.household_chat_messages where created_at < now() - interval '48 hours'$$
);
