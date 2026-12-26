-- BEST-EFFORT ROLLBACK for 20261225091725_expense_idempotency_and_household_loans.sql
-- Written 2026-12-26 from the migration source; NOT tested against production.
-- WARNING — DATA LOSS: dropping household_loans / household_loan_repayments
-- deletes the whole Money-lent ledger, and dropping expense_type /
-- idempotency_key loses fixed/variable marking and duplicate protection.
-- Export those tables first. Run in reverse migration order (roll back
-- 20261225092015 stub and 20261225224555 first if applied). Tell Muse first.

-- Take the loan tables out of the realtime publication.
do $$
begin
  if exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='household_loans') then
    alter publication supabase_realtime drop table public.household_loans;
  end if;
  if exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='household_loan_repayments') then
    alter publication supabase_realtime drop table public.household_loan_repayments;
  end if;
end;
$$;

drop table if exists public.household_loan_repayments;
drop table if exists public.household_loans;
drop function if exists private.validate_household_loan_repayment();
drop function if exists private.sync_household_loan_recovery();

-- The suspended-account guards this migration attached to the recurring /
-- category tables. WARNING: dropping them un-guards those tables; only do
-- this as part of a full rollback of the suspended-account baseline.
-- (Commented out on purpose — uncomment only if that is really intended.)
-- do $$
-- declare t text;
-- begin
--   foreach t in array array['recurring_expenses','household_expense_categories'] loop
--     execute format('drop policy if exists account_active_guard on public.%I', t);
--     execute format('drop trigger if exists reject_suspended_account_write on public.%I', t);
--   end loop;
-- end;
-- $$;

drop index if exists public.household_expenses_idempotency_once;
alter table public.household_expenses
  drop constraint if exists household_expenses_expense_type_check,
  drop column if exists expense_type,
  drop column if exists idempotency_key;
