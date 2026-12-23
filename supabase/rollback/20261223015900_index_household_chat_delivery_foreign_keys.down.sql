-- Roll back only the four indexes created by the matching up migration.
DROP INDEX IF EXISTS public.household_chat_messages_sender_id_idx;
DROP INDEX IF EXISTS public.household_chat_push_deliveries_household_id_idx;
DROP INDEX IF EXISTS public.household_chat_push_deliveries_recipient_id_idx;
DROP INDEX IF EXISTS public.household_chat_push_deliveries_subscription_id_idx;
