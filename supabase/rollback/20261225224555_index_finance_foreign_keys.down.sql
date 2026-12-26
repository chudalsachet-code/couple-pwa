-- Rollback for 20261225224555_index_finance_foreign_keys.sql
-- Drops only the two indexes that migration added; no data is touched.
-- Queries filtering on those columns may get slower.
drop index if exists public.household_expense_categories_created_by_idx;
drop index if exists public.recurring_expenses_owner_id_idx;
