-- Cover the two foreign keys identified by the live Supabase performance advisor.
-- These indexes support creator/owner lookups and FK checks without changing table data.

create index if not exists household_expense_categories_created_by_idx
  on public.household_expense_categories (created_by);

create index if not exists recurring_expenses_owner_id_idx
  on public.recurring_expenses (owner_id);
