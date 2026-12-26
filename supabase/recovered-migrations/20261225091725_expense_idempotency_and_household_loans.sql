-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Add expense idempotency/type metadata and a privacy-scoped loans-given ledger.
-- All client-facing access stays authenticated + RLS scoped; no service_role access is introduced.

alter table public.household_expenses
  add column if not exists expense_type text not null default 'variable',
  add column if not exists idempotency_key text;

alter table public.household_expenses
  drop constraint if exists household_expenses_expense_type_check;
alter table public.household_expenses
  add constraint household_expenses_expense_type_check
  check (expense_type in ('fixed','variable'));

update public.household_expenses
  set expense_type = 'fixed'
  where recurring_id is not null and expense_type <> 'fixed';

create unique index if not exists household_expenses_idempotency_once
  on public.household_expenses (household_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.household_loans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  borrower_name text not null check (char_length(btrim(borrower_name)) between 1 and 80),
  relationship text not null check (relationship in ('friend','family')),
  amount numeric(12,2) not null check (amount > 0),
  lent_on date not null default current_date,
  due_on date,
  privacy_scope text not null default 'household'
    check (privacy_scope in ('household','private')),
  recovered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_on is null or due_on >= lent_on)
);

create index if not exists household_loans_household_created_idx
  on public.household_loans (household_id, created_at desc);
create index if not exists household_loans_creator_idx
  on public.household_loans (created_by, created_at desc);
create index if not exists household_loans_scope_creator_idx
  on public.household_loans (household_id, privacy_scope, created_by);

alter table public.household_loans enable row level security;
drop policy if exists household_loans_select_visible on public.household_loans;
create policy household_loans_select_visible on public.household_loans
  for select to authenticated
  using (
    public.is_household_member(household_id)
    and (privacy_scope = 'household' or created_by = (select auth.uid()))
  );
drop policy if exists household_loans_insert_creator on public.household_loans;
create policy household_loans_insert_creator on public.household_loans
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_household_member(household_id)
    and privacy_scope in ('household','private')
  );
drop policy if exists household_loans_update_creator on public.household_loans;
create policy household_loans_update_creator on public.household_loans
  for update to authenticated
  using (created_by = (select auth.uid()) and public.is_household_member(household_id))
  with check (created_by = (select auth.uid()) and public.is_household_member(household_id));
drop policy if exists household_loans_delete_creator on public.household_loans;
create policy household_loans_delete_creator on public.household_loans
  for delete to authenticated
  using (created_by = (select auth.uid()) and public.is_household_member(household_id));

revoke all on public.household_loans from anon, public;
grant select, insert, update, delete on public.household_loans to authenticated;

create table if not exists public.household_loan_repayments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  loan_id uuid not null references public.household_loans(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint household_loan_repayments_idempotency unique (household_id, idempotency_key)
);

create index if not exists household_loan_repayments_loan_date_idx
  on public.household_loan_repayments (loan_id, paid_on, created_at);
create index if not exists household_loan_repayments_creator_idx
  on public.household_loan_repayments (created_by);

alter table public.household_loan_repayments enable row level security;
drop policy if exists loan_repayments_select_visible on public.household_loan_repayments;
create policy loan_repayments_select_visible on public.household_loan_repayments
  for select to authenticated
  using (
    exists (
      select 1 from public.household_loans l
      where l.id = loan_id and l.household_id = household_loan_repayments.household_id
        and public.is_household_member(l.household_id)
        and (l.privacy_scope = 'household' or l.created_by = (select auth.uid()))
    )
  );
drop policy if exists loan_repayments_insert_visible on public.household_loan_repayments;
create policy loan_repayments_insert_visible on public.household_loan_repayments
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.household_loans l
      where l.id = loan_id and l.household_id = household_loan_repayments.household_id
        and public.is_household_member(l.household_id)
        and (l.privacy_scope = 'household' or l.created_by = (select auth.uid()))
    )
  );
drop policy if exists loan_repayments_delete_creator on public.household_loan_repayments;
create policy loan_repayments_delete_creator on public.household_loan_repayments
  for delete to authenticated
  using (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.household_loans l
      where l.id = loan_id and l.household_id = household_loan_repayments.household_id
        and public.is_household_member(l.household_id)
        and (l.privacy_scope = 'household' or l.created_by = (select auth.uid()))
    )
  );

revoke all on public.household_loan_repayments from anon, public;
grant select, insert, delete on public.household_loan_repayments to authenticated;

-- Serialize repayments on the parent row before insert, so two devices cannot
-- concurrently record more than the principal amount.
create or replace function private.validate_household_loan_repayment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $loan$
declare
  v_principal numeric(12,2);
  v_household_id uuid;
  v_total numeric(12,2);
begin
  if new.created_by is distinct from (select auth.uid()) then
    raise exception 'Repayment creator must match the signed-in user.' using errcode = '42501';
  end if;
  select l.amount, l.household_id into v_principal, v_household_id
    from public.household_loans l where l.id = new.loan_id for update;
  if not found or v_household_id is distinct from new.household_id then
    raise exception 'Loan not found in this household.' using errcode = '23503';
  end if;
  select coalesce(sum(r.amount), 0) into v_total
    from public.household_loan_repayments r where r.loan_id = new.loan_id;
  if v_total + new.amount > v_principal then
    raise exception 'Repayments cannot exceed the amount lent.' using errcode = '23514';
  end if;
  return new;
end;
$loan$;
revoke all on function private.validate_household_loan_repayment() from public, anon, authenticated;
drop trigger if exists household_loan_repayment_validate on public.household_loan_repayments;
create trigger household_loan_repayment_validate
  before insert on public.household_loan_repayments
  for each row execute function private.validate_household_loan_repayment();

-- Recalculate recovered_at after each repayment or undo.
create or replace function private.sync_household_loan_recovery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $loan$
declare
  v_loan_id uuid;
  v_total numeric(12,2);
  v_principal numeric(12,2);
  v_household_id uuid;
begin
  v_loan_id := case when tg_op = 'DELETE' then old.loan_id else new.loan_id end;
  select l.amount, l.household_id into v_principal, v_household_id
    from public.household_loans l where l.id = v_loan_id for update;
  if not found then
    if tg_op = 'DELETE' then return old; end if;
    raise exception 'Loan not found.' using errcode = '23503';
  end if;
  select coalesce(sum(r.amount), 0) into v_total
    from public.household_loan_repayments r where r.loan_id = v_loan_id;
  update public.household_loans
    set recovered_at = case when v_total >= v_principal then coalesce(recovered_at, now()) else null end,
        updated_at = now()
    where id = v_loan_id and household_id = v_household_id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$loan$;
revoke all on function private.sync_household_loan_recovery() from public, anon, authenticated;
drop trigger if exists household_loan_repayment_recovery on public.household_loan_repayments;
create trigger household_loan_repayment_recovery
  after insert or delete on public.household_loan_repayments
  for each row execute function private.sync_household_loan_recovery();

-- New RLS tables created after the account suspension baseline must get its restrictive guard too.
drop policy if exists account_active_guard on public.household_loans;
create policy account_active_guard on public.household_loans as restrictive
  for all to authenticated using (private.account_is_active()) with check (private.account_is_active());
drop trigger if exists reject_suspended_account_write on public.household_loans;
create trigger reject_suspended_account_write before insert or update or delete on public.household_loans
  for each row execute function private.reject_suspended_account_write();

drop policy if exists account_active_guard on public.household_loan_repayments;
create policy account_active_guard on public.household_loan_repayments as restrictive
  for all to authenticated using (private.account_is_active()) with check (private.account_is_active());
drop trigger if exists reject_suspended_account_write on public.household_loan_repayments;
create trigger reject_suspended_account_write before insert or update or delete on public.household_loan_repayments
  for each row execute function private.reject_suspended_account_write();


-- Keep newly created recurring/category tables under the existing suspended-account baseline.
-- The baseline migration predates these tables, so attach the same restrictive RLS + write guard.
DO $guard$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['recurring_expenses','household_expense_categories'] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS account_active_guard ON public.%I', t);
      EXECUTE format('CREATE POLICY account_active_guard ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (private.account_is_active()) WITH CHECK (private.account_is_active())', t);
      EXECUTE format('DROP TRIGGER IF EXISTS reject_suspended_account_write ON public.%I', t);
      EXECUTE format('CREATE TRIGGER reject_suspended_account_write BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.reject_suspended_account_write()', t);
    END IF;
  END LOOP;
END;
$guard$;

-- Realtime subscriptions are household-scoped by RLS; add both loan tables to the publication.
DO $realtime$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='household_loans') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.household_loans;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='household_loan_repayments') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.household_loan_repayments;
  END IF;
END;
$realtime$;

