-- Safe rollback: revoke the new client surface but retain every loan, repayment and expense record.
-- The tables, RLS policies, indexes and expense metadata remain available for a forward migration.
revoke all on public.household_loan_repayments from authenticated, anon, public;
revoke all on public.household_loans from authenticated, anon, public;

drop trigger if exists household_loan_repayment_recovery on public.household_loan_repayments;
drop trigger if exists household_loan_repayment_validate on public.household_loan_repayments;
drop function if exists private.sync_household_loan_recovery();
drop function if exists private.validate_household_loan_repayment();

-- Keep the expense idempotency index and columns: they are harmless and preserve deduplication
-- history if the feature is re-enabled. No user-entered rows are deleted.
