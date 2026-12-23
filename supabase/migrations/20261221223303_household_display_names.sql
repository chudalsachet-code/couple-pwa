-- Recovered verbatim from supabase_migrations.schema_migrations.statements
-- for the already-applied production migration 20261221223303.
-- Do not re-apply manually to production; the version is already recorded there.

-- 1. Each household member gets a display name (used for reminders, expenses, push targeting).
alter table public.household_members add column if not exists display_name text;
-- Backfill from the name already stored on each member's own shifts (the name the app has been using).
update public.household_members hm
set display_name = (select s.person from public.shifts s where s.owner_id = hm.user_id and coalesce(btrim(s.person),'') <> '' limit 1)
where hm.display_name is null;

-- 2. New approved households record the member's display name.
create or replace function public.provision_approved_household() returns trigger
language plpgsql security definer set search_path=public,auth as $$
declare new_household_id uuid;
begin
  if old.status='pending' and new.status='approved' then
    insert into public.households(name,created_by) values(new.household_name,new.user_id) returning id into new_household_id;
    insert into public.household_members(household_id,user_id,role,display_name,created_at)
      values(new_household_id,new.user_id,'admin',nullif(btrim(new.display_name),''),now());
    new.reviewed_at=now();
  elsif old.status='pending' and new.status='rejected' then
    new.reviewed_at=now();
  end if;
  return new;
end; $$;

-- 3. The two hard-coded names in CHECK constraints stopped any other household using reminders/expenses.
alter table public.reminders drop constraint if exists reminders_for_person_check;
alter table public.reminders add constraint reminders_for_person_check
  check (char_length(btrim(for_person)) between 1 and 40);
alter table public.household_expenses drop constraint if exists household_expenses_paid_by_check;
alter table public.household_expenses add constraint household_expenses_paid_by_check
  check (char_length(btrim(paid_by)) between 1 and 40);

-- 4. Push targeting: match the reminder's person to the member's display name (case-insensitive).
--    Members without a display name keep the old admin/member mapping so nothing regresses.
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
          and (d.status in ('pending', 'failed') or (d.status = 'processing' and d.locked_until <= now()))
        order by r.remind_at, d.created_at
        limit 100
        for update of d skip locked
    ),
    claimed as (
        update public.reminder_push_deliveries as d
        set status = 'processing', locked_until = now() + interval '5 minutes', attempts = d.attempts + 1, updated_at = now()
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
