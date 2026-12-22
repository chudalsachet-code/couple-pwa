drop function if exists public.claim_due_household_chat_pushes();
drop trigger if exists enqueue_household_chat_push_deliveries_after_insert on public.household_chat_messages;
drop function if exists public.enqueue_household_chat_push_deliveries();
drop table if exists public.household_chat_push_deliveries;
