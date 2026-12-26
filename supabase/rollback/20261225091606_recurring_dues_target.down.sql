-- Reverses only the additive recurring-dues extension. Existing recurring rows remain.
drop index if exists public.recurring_expenses_active_due_idx;
alter table public.recurring_expenses
  drop column if exists last_paid_on,
  drop column if exists covered_amount,
  drop column if exists owner_id,
  drop column if exists is_active,
  drop column if exists billing_cycle;
