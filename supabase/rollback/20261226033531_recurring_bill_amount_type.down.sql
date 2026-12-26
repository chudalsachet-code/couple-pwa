-- BEST-EFFORT ROLLBACK for 20261226033531_recurring_bill_amount_type.sql
-- Written 2026-12-26; NOT tested against production.
-- WARNING — DATA LOSS: dropping amount_type loses which regular bills were
-- marked Fixed vs Varies. Export recurring_expenses first if that matters.
-- The app version that reads amount_type must be rolled back first, or the
-- Bills screen will error.
alter table public.recurring_expenses
  drop column if exists amount_type;
