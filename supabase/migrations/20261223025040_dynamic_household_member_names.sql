-- Allow each isolated household to use its own member names for expense payers and reminders.
-- This changes constraints, not stored rows. Existing data is validated before completion.

alter table public.household_members
  drop constraint if exists household_members_display_name_check;
alter table public.household_members
  add constraint household_members_display_name_check
  check (display_name is null or char_length(btrim(display_name)) between 1 and 40) not valid;
alter table public.household_members
  validate constraint household_members_display_name_check;

-- Replace the legacy two-name allow-list with a household-name length constraint.
alter table public.household_expenses
  drop constraint if exists household_expenses_paid_by_check;
alter table public.household_expenses
  add constraint household_expenses_paid_by_check
  check (char_length(btrim(paid_by)) between 1 and 40) not valid;
alter table public.household_expenses
  validate constraint household_expenses_paid_by_check;

alter table public.reminders
  drop constraint if exists reminders_for_person_check;
alter table public.reminders
  add constraint reminders_for_person_check
  check (char_length(btrim(for_person)) between 1 and 40) not valid;
alter table public.reminders
  validate constraint reminders_for_person_check;
