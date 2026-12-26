-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

create index if not exists household_expense_categories_created_by_idx
  on public.household_expense_categories (created_by);
create index if not exists recurring_expenses_owner_id_idx
  on public.recurring_expenses (owner_id);
