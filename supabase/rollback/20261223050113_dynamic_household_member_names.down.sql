-- Restore the pre-flexible-payer constraint and remove the new member/reminder checks.
-- This does not delete rows, but after rollback any non-Sachet/Sandhya payer will fail future writes.

alter table public.household_members
  drop constraint if exists household_members_display_name_check;

alter table public.reminders
  drop constraint if exists reminders_for_person_check;

alter table public.household_expenses
  drop constraint if exists household_expenses_paid_by_check;
alter table public.household_expenses
  add constraint household_expenses_paid_by_check
  check (paid_by in ('Sachet','Sandhya')) not valid;
