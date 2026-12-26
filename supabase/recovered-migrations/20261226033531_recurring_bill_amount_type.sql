-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

alter table public.recurring_expenses
  add column if not exists amount_type text not null default 'fixed'
  constraint recurring_expenses_amount_type_check check (amount_type in ('fixed','variable'));
