-- Cover foreign-key lookups used by household chat and push delivery joins.
CREATE INDEX IF NOT EXISTS household_chat_messages_sender_id_idx
  ON public.household_chat_messages(sender_id);

CREATE INDEX IF NOT EXISTS household_chat_push_deliveries_household_id_idx
  ON public.household_chat_push_deliveries(household_id);

CREATE INDEX IF NOT EXISTS household_chat_push_deliveries_recipient_id_idx
  ON public.household_chat_push_deliveries(recipient_id);

CREATE INDEX IF NOT EXISTS household_chat_push_deliveries_subscription_id_idx
  ON public.household_chat_push_deliveries(subscription_id);
