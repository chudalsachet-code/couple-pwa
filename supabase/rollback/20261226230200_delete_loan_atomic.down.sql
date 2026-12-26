-- Rollback for 20261226230200_delete_loan_atomic.sql
-- Drops the atomic loan-delete RPC. The frontend then falls back to its
-- previous two-step delete (repayments first, then the loan), so loan
-- deletion keeps working with the weaker atomicity. No data is touched.

drop function if exists public.delete_loan_atomic(uuid, uuid);
