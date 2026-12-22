-- Queue Web Push deliveries for household chat messages.
-- A recipient receives a push on each subscribed device; the sender is excluded.
create table if not exists public.household_chat_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.household_chat_messages(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  locked_until timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint household_chat_push_deliveries_message_subscription_key
    unique (message_id, subscription_id)
);

create index if not exists household_chat_push_deliveries_pending_idx
  on public.household_chat_push_deliveries (status, locked_until, created_at);

alter table public.household_chat_push_deliveries enable row level security;
revoke all on public.household_chat_push_deliveries from public, anon, authenticated;
grant all on public.household_chat_push_deliveries to service_role;

create or replace function public.enqueue_household_chat_push_deliveries()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The chat table's own RLS remains the primary write authorization.
  -- This additional check prevents the trigger from queuing a forged sender.
  if auth.uid() is not null and new.sender_id is distinct from auth.uid() then
    raise exception 'Chat sender must match the authenticated user';
  end if;

  if not exists (
    select 1
    from public.household_members hm
    where hm.household_id = new.household_id
      and hm.user_id = new.sender_id
  ) then
    raise exception 'Chat sender is not a member of this household';
  end if;

  insert into public.household_chat_push_deliveries (
    message_id, household_id, recipient_id, subscription_id
  )
  select
    new.id, new.household_id, hm.user_id, ps.id
  from public.household_members hm
  join public.push_subscriptions ps
    on ps.household_id = new.household_id
   and ps.user_id = hm.user_id
  where hm.household_id = new.household_id
    and hm.user_id <> new.sender_id
  on conflict (message_id, subscription_id) do nothing;

  return new;
end;
$$;

revoke all on function public.enqueue_household_chat_push_deliveries() from public, anon;
grant execute on function public.enqueue_household_chat_push_deliveries() to authenticated, service_role;

drop trigger if exists enqueue_household_chat_push_deliveries_after_insert
  on public.household_chat_messages;
create trigger enqueue_household_chat_push_deliveries_after_insert
  after insert on public.household_chat_messages
  for each row execute function public.enqueue_household_chat_push_deliveries();

create or replace function public.claim_due_household_chat_pushes()
returns table (
  delivery_id uuid,
  message_id uuid,
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  sender_name text,
  attempts integer
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  return query
  with candidates as (
    select d.id
    from public.household_chat_push_deliveries d
    where d.attempts < 5
      and (
        d.status in ('pending', 'failed')
        or (d.status = 'processing' and d.locked_until <= now())
      )
    order by d.created_at
    limit 100
    for update of d skip locked
  ),
  claimed as (
    update public.household_chat_push_deliveries d
    set status = 'processing',
        locked_until = now() + interval '5 minutes',
        attempts = d.attempts + 1,
        updated_at = now()
    from candidates c
    where d.id = c.id
    returning d.id as delivery_id, d.message_id, d.subscription_id,
              d.household_id, d.attempts
  )
  select
    c.delivery_id,
    c.message_id,
    c.subscription_id,
    ps.endpoint,
    ps.p256dh,
    ps.auth,
    coalesce(nullif(btrim(sender.display_name), ''), 'A household member')::text,
    c.attempts
  from claimed c
  join public.household_chat_messages m on m.id = c.message_id
  join public.push_subscriptions ps on ps.id = c.subscription_id
  left join lateral (
    select hm.display_name
    from public.household_members hm
    where hm.household_id = c.household_id
      and hm.user_id = m.sender_id
    limit 1
  ) sender on true;
end;
$$;

revoke all on function public.claim_due_household_chat_pushes() from public, anon, authenticated;
grant execute on function public.claim_due_household_chat_pushes() to service_role;
