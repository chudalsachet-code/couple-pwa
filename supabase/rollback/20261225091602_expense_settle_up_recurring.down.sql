-- Turns the feature off without deleting anything people entered.
-- The new columns and the recurring_expenses rows are kept; the app hides settle-up and
-- recurring expenses when it can no longer read the table.
revoke all on public.recurring_expenses from authenticated;
drop trigger if exists rename_recurring_payer_trigger on public.household_members;
drop index if exists public.household_expenses_recurring_once;
