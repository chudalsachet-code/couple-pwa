-- Own-behalf money rules, enforced in the database.
--
-- The app now: paid-by is always the signed-in user, split is optional
-- (empty means just the payer; ticked names are other household members),
-- and nobody can
-- edit another member's expense/bill. This migration makes those rules hold
-- even if a client is tampered with:
--   * INSERT: created_by / paid_by_id are forced to auth.uid(), paid_by is
--     forced to that member's display name.
--   * INSERT/UPDATE: split_between empty/null becomes just the payer, the
--     payer is always included, and every id must be a current member of
--     the same household (settlement rows excepted).
--   * UPDATE: only the creator/payer may change a row, and who paid can
--     never change. Marking rows settled (settled_at only) stays allowed.
--   * Reminders: created_by and for_person are forced to the signed-in user.
-- Requests with no auth.uid() (service role / SQL editor) are left alone.
-- The frontend already enforces all of this, so the app works before this
-- migration is applied; applying it closes the direct-API spoofing path.

create or replace function public.enforce_own_behalf_expense()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_members int;
  v_bad int;
begin
  if v_uid is null then
    return new;
  end if;

  select display_name into v_name
    from public.household_members
   where household_id = new.household_id and user_id = v_uid;
  if v_name is null then
    raise exception 'Not a member of this household';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := v_uid;
    new.paid_by_id := v_uid;
    new.paid_by := v_name;
  else
    -- Settling up stamps settled_at on shared rows, including a partner's;
    -- allow an update that changes nothing else.
    if (to_jsonb(new) - 'settled_at' - 'updated_at')
       = (to_jsonb(old) - 'settled_at' - 'updated_at') then
      return new;
    end if;
    if coalesce(old.created_by, old.paid_by_id) is distinct from v_uid
       and old.paid_by_id is distinct from v_uid
       and not (old.created_by is null and old.paid_by_id is null
                and lower(btrim(old.paid_by)) = lower(btrim(v_name))) then
      raise exception 'You can only edit your own expenses';
    end if;
    new.created_by := old.created_by;
    new.paid_by_id := old.paid_by_id;
    new.paid_by := old.paid_by;
    new.household_id := old.household_id;
  end if;

  select count(*) into v_members
    from public.household_members where household_id = new.household_id;

  if coalesce(new.is_settlement, false) then
    return new;
  end if;

  -- Split is optional: nobody ticked means just the payer.
  if coalesce(array_length(new.split_between, 1), 0) = 0 then
    new.split_between := array[coalesce(new.paid_by_id, new.created_by, v_uid)];
  elsif new.paid_by_id is not null and not (new.paid_by_id = any(new.split_between)) then
    new.split_between := array[new.paid_by_id] || new.split_between;
  end if;

  if new.split_between is not null then
    select count(*) into v_bad
      from unnest(new.split_between) as sid
     where not exists (
       select 1 from public.household_members m
        where m.household_id = new.household_id and m.user_id = sid);
    if v_bad > 0 then
      raise exception 'Split choices must be people in this household';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_own_behalf_expense on public.household_expenses;
create trigger enforce_own_behalf_expense
  before insert or update on public.household_expenses
  for each row execute function public.enforce_own_behalf_expense();

-- Regular bills / installments carry the same payer + split. Guarded in
-- case the recurring schema is absent in some environment. Marking a bill
-- paid updates next_due/covered_amount/last_paid_on (and installment
-- counters) and may be done by either member, since the payment expense
-- itself is recorded under whoever actually paid.
do $$
begin
  if to_regclass('public.recurring_expenses') is not null then
    execute $fn$
      create or replace function public.enforce_own_behalf_recurring()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_uid uuid := auth.uid();
        v_name text;
        v_members int;
        v_bad int;
      begin
        if v_uid is null then
          return new;
        end if;
        select display_name into v_name
          from public.household_members
         where household_id = new.household_id and user_id = v_uid;
        if v_name is null then
          raise exception 'Not a member of this household';
        end if;
        if tg_op = 'INSERT' then
          new.created_by := v_uid;
          new.paid_by_id := v_uid;
          new.paid_by := v_name;
        else
          -- Payment bookkeeping by either member stays allowed.
          if (to_jsonb(new) - 'next_due' - 'covered_amount' - 'last_paid_on'
                - 'payments_made' - 'is_active' - 'updated_at' - 'description')
             = (to_jsonb(old) - 'next_due' - 'covered_amount' - 'last_paid_on'
                - 'payments_made' - 'is_active' - 'updated_at' - 'description') then
            return new;
          end if;
          if coalesce(old.created_by, old.paid_by_id) is distinct from v_uid
             and old.paid_by_id is distinct from v_uid
             and not (old.created_by is null and old.paid_by_id is null
                      and lower(btrim(old.paid_by)) = lower(btrim(v_name))) then
            raise exception 'You can only edit your own regular bills';
          end if;
          new.created_by := old.created_by;
          new.paid_by_id := old.paid_by_id;
          new.paid_by := old.paid_by;
          new.household_id := old.household_id;
        end if;
        select count(*) into v_members
          from public.household_members where household_id = new.household_id;
        -- Split is optional: nobody ticked means just the payer.
        if coalesce(array_length(new.split_between, 1), 0) = 0 then
          new.split_between := array[coalesce(new.paid_by_id, new.created_by, v_uid)];
        elsif new.paid_by_id is not null and not (new.paid_by_id = any(new.split_between)) then
          new.split_between := array[new.paid_by_id] || new.split_between;
        end if;
        if new.split_between is not null then
          select count(*) into v_bad
            from unnest(new.split_between) as sid
           where not exists (
             select 1 from public.household_members m
              where m.household_id = new.household_id and m.user_id = sid);
          if v_bad > 0 then
            raise exception 'Split choices must be people in this household';
          end if;
        end if;
        return new;
      end;
      $body$;
    $fn$;
    execute 'drop trigger if exists enforce_own_behalf_recurring on public.recurring_expenses';
    execute 'create trigger enforce_own_behalf_recurring
      before insert or update on public.recurring_expenses
      for each row execute function public.enforce_own_behalf_recurring()';
  end if;
end $$;

-- Reminders are only ever for the signed-in user.
create or replace function public.enforce_own_reminder()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
begin
  if v_uid is null then
    return new;
  end if;
  select display_name into v_name
    from public.household_members
   where household_id = new.household_id and user_id = v_uid;
  if v_name is null then
    raise exception 'Not a member of this household';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := v_uid;
    new.for_person := v_name;
  elsif old.created_by is distinct from v_uid
        and (to_jsonb(new) - 'notified_at' - 'status')
            is distinct from (to_jsonb(old) - 'notified_at' - 'status') then
    raise exception 'You can only edit your own reminders';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_own_reminder on public.reminders;
create trigger enforce_own_reminder
  before insert or update on public.reminders
  for each row execute function public.enforce_own_reminder();
