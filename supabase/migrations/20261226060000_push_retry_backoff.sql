-- Push retry backoff. Previously a failed delivery was re-claimed on the next
-- one-minute cron run, so all 5 attempts could burn within ~5 minutes during a
-- push-service outage and the reminder/chat push was then lost for good.
--
-- Each claim now stamps next_attempt_at with exponential backoff
-- (2, 4, 8, 16, then 30 minutes), and the claim queries skip rows whose
-- next_attempt_at is still in the future. Stamping at claim time means the
-- backoff holds even if the Edge Function crashes before recording the failure.
-- Existing rows get next_attempt_at = null, i.e. immediately claimable, so
-- nothing already queued is delayed by applying this.
-- Apply this migration on its own, before deploying the updated
-- send-reminder-push function; do not bulk-push.

alter table public.reminder_push_deliveries
  add column if not exists next_attempt_at timestamptz;
alter table public.household_chat_push_deliveries
  add column if not exists next_attempt_at timestamptz;

create or replace function public.claim_due_reminder_pushes()
returns table(delivery_id uuid, reminder_id uuid, subscription_id uuid, endpoint text, p256dh text, auth text, title text, description text, remind_at timestamp with time zone, attempts integer)
language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
begin
    insert into public.reminder_push_deliveries as existing (reminder_id, subscription_id, status, attempts, created_at, updated_at)
    select r.id, ps.id, 'pending', 0, now(), now()
    from public.reminders as r
    join public.household_members as hm on hm.household_id = r.household_id
    join public.push_subscriptions as ps on ps.household_id = r.household_id and ps.user_id = hm.user_id
    where lower(trim(r.status)) = 'pending'
      and r.remind_at <= now()
      and r.push_sent_at is null
      and (
          lower(trim(coalesce(r.for_person, 'both'))) = 'both'
          or (hm.display_name is not null and lower(trim(r.for_person)) = lower(trim(hm.display_name)))
          or (hm.display_name is null and lower(trim(r.for_person)) = 'sachet' and lower(trim(hm.role)) = 'admin')
          or (hm.display_name is null and lower(trim(r.for_person)) = 'sandhya' and lower(trim(hm.role)) = 'member')
      )
    on conflict (reminder_id, subscription_id) do nothing;

    return query
    with candidates as (
        select d.id
        from public.reminder_push_deliveries as d
        join public.reminders as r on r.id = d.reminder_id
        where lower(trim(r.status)) = 'pending'
          and r.remind_at <= now()
          and r.push_sent_at is null
          and d.attempts < 5
          and (d.next_attempt_at is null or d.next_attempt_at <= now())
          and (d.status in ('pending', 'failed') or (d.status = 'processing' and d.locked_until <= now()))
        order by r.remind_at, d.created_at
        limit 100
        for update of d skip locked
    ),
    claimed as (
        update public.reminder_push_deliveries as d
        set status = 'processing', locked_until = now() + interval '5 minutes', attempts = d.attempts + 1, updated_at = now(),
            next_attempt_at = now() + make_interval(mins => least(power(2, d.attempts + 1)::integer, 30))
        from candidates as c
        where d.id = c.id
        returning d.id as delivery_id, d.reminder_id as reminder_id, d.subscription_id as subscription_id, d.attempts as attempts
    )
    select c.delivery_id, r.id, ps.id, ps.endpoint, ps.p256dh, ps.auth, r.title, r.description, r.remind_at, c.attempts
    from claimed as c
    join public.reminders as r on r.id = c.reminder_id
    join public.push_subscriptions as ps on ps.id = c.subscription_id;
end;
$function$;

revoke all on function public.claim_due_reminder_pushes() from public, anon, authenticated;
grant execute on function public.claim_due_reminder_pushes() to service_role;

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
      and (d.next_attempt_at is null or d.next_attempt_at <= now())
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
        updated_at = now(),
        next_attempt_at = now() + make_interval(mins => least(power(2, d.attempts + 1)::integer, 30))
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
