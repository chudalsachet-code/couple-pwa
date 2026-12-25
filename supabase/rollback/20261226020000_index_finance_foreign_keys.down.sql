-- Remove only the two supporting indexes added by this migration.
drop index if exists public.household_expense_categories_created_by_idx;
drop index if exists public.recurring_expenses_owner_id_idx;
