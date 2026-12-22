-- Roll back household live chat only; existing schema objects are untouched.
drop table if exists public.household_chat_messages;
