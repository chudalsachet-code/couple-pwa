-- Household-only live chat messages. Safe to apply once to the existing schema.
create table if not exists public.household_chat_messages (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists household_chat_messages_household_created_idx
  on public.household_chat_messages (household_id, created_at);

alter table public.household_chat_messages enable row level security;

grant select, insert on public.household_chat_messages to authenticated;
revoke all on public.household_chat_messages from anon;

drop policy if exists "Household members can read household chat" on public.household_chat_messages;
create policy "Household members can read household chat"
  on public.household_chat_messages
  for select
  to authenticated
  using (public.is_household_member(household_id));

drop policy if exists "Household members can send household chat" on public.household_chat_messages;
create policy "Household members can send household chat"
  on public.household_chat_messages
  for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_household_member(household_id)
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'household_chat_messages'
  ) then
    alter publication supabase_realtime add table public.household_chat_messages;
  end if;
end
$$;
