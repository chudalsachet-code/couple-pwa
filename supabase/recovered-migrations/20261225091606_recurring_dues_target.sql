-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Extend the existing recurring-expense model without replacing rows or changing RLS.
alter table public.recurring_expenses
  add column if not exists billing_cycle text not null default 'monthly'
    check (billing_cycle in ('weekly','fortnightly','monthly','quarterly','yearly')),
  add column if not exists is_active boolean not null default true,
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists covered_amount numeric(12,2) not null default 0
    check (covered_amount >= 0),
  add column if not exists last_paid_on date;

-- Existing records retain their original monthly day_of_month and next_due values.
create index if not exists recurring_expenses_active_due_idx
  on public.recurring_expenses (household_id, next_due) where is_active = true;

