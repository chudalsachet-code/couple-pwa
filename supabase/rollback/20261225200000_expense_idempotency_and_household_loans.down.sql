-- Safe rollback: remove client access and new metadata while retaining all loan and repayment history.
-- Loans are user-entered financial records, so this script intentionally does not drop or delete them.
revoke all on public.household_loan_repayments from authenticated, anon, public;
revoke all on public.household_loans from authenticated, anon, public;

drop trigger if exists household_loan_repayment_recovery on public.household_loan_repayments;
drop function if exists private.sync_household_loan_recovery();

drop policy if exists account_active_guard on public.household_loan_repayments;
drop trigger if exists reject_suspended_account_write on public.household_loan_repayments;
drop policy if exists account_active_guard on public.household_loans;
drop trigger if exists reject_suspended_account_write on public.household_loans;

-- Preserve the tables, indexes and user records; access can be restored by a forward migration.
alter table public.household_expenses drop constraint if exists household_expenses_expense_type_check;
alter table public.household_expenses drop column if exists idempotency_key;
alter table public.household_expenses drop column if exists expense_type;
