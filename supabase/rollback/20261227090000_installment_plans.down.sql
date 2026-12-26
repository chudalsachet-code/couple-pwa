-- Emergency rollback for 20261227090000_installment_plans.sql.
-- WARNING: drops installment plan data (totals/counts). Bills keep working
-- as plain recurring bills. Do not run unless Muse tells you to.
alter table public.recurring_expenses
  drop constraint if exists recurring_expenses_installment_check,
  drop constraint if exists recurring_expenses_kind_check,
  drop column if exists payments_made,
  drop column if exists payments_total,
  drop column if exists total_amount,
  drop column if exists kind;
