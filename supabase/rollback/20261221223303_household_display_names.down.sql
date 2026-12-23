-- Guarded semantic rollback for 20261221223303_household_display_names.
-- Supabase has no stored rollback for this migration. The prior
-- provision_approved_household() body is restored from
-- supabase/setup/ADMIN_ACCOUNT_APPROVAL.sql. The prior reminder-push matcher
-- is reconstructed from the forward migration's explicit "old admin/member
-- mapping" comment; it is not byte-for-byte historical source.
--
-- This rollback removes household_members.display_name and its stored values.
-- It must only run after dependent migrations (notably household chat push)
-- have been rolled back, an owner has explicitly approved the data loss, and
-- a restorable backup has been verified.

begin;

do $guard$
begin
  if current_setting('app.allow_destructive_rollback', true) is distinct from 'true' then
    raise exception
      'Refusing display-name rollback. Obtain explicit owner approval, verify a restorable backup, then set app.allow_destructive_rollback=true in this session.';
  end if;

  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname <> 'claim_due_reminder_pushes'
      and p.prosrc ilike '%household_members%'
      and p.prosrc ilike '%display_name%'
  ) then
    raise exception
      'A public function still references household_members.display_name. Roll back dependent migrations first.';
  end if;
end;
$guard$;

-- Restore the pre-migration trigger behavior from ADMIN_ACCOUNT_APPROVAL.sql.
create or replace function public.provision_approved_household() returns trigger
language plpgsql security definer set search_path=public,auth as $$
declare new_household_id uuid;
begin
  if old.status='pending' and new.status='approved' then
    insert into public.households(name,created_by) values(new.household_name,new.user_id) returning id into new_household_id;
    insert into public.household_members(household_id,user_id,role,created_at) values(new_household_id,new.user_id,'admin',now());
    new.reviewed_at=now();
  elsif old.status='pending' and new.status='rejected' then
    new.reviewed_at=now();
  end if;
  return new;
end; $$;
revoke all on function public.provision_approved_household() from public, anon, authenticated;

-- Restore the prior role-based targeting behavior described by the recovered
-- migration. This is a semantic reconstruction because the previous body was
-- not retained in Git or in the Supabase migration rollback field.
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
          or (lower(trim(r.for_person)) = 'sachet' and lower(trim(hm.role)) = 'admin')
          or (lower(trim(r.for_person)) = 'sandhya' and lower(trim(hm.role)) = 'member')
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

-- Recreate the old allow-list checks without scanning/rejecting historical
-- values. Fresh and updated rows must follow the pre-migration allow-list.
alter table public.reminders drop constraint if exists reminders_for_person_check;
alter table public.reminders add constraint reminders_for_person_check
  check (for_person is null or for_person in ('Sachet', 'Sandhya', 'both')) not valid;

alter table public.household_expenses drop constraint if exists household_expenses_paid_by_check;
alter table public.household_expenses add constraint household_expenses_paid_by_check
  check (paid_by in ('Sachet', 'Sandhya')) not valid;

-- This is intentionally data-destructive and occurs last.
alter table public.household_members drop column if exists display_name;

commit;
