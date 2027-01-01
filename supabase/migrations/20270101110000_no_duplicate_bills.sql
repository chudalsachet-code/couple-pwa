-- One regular bill per name and date in a household, and one recorded payment for it.
create unique index if not exists recurring_expenses_name_due_once on public.recurring_expenses
  (household_id, lower(regexp_replace(btrim(description), '\s+', ' ', 'g')), next_due) where is_active;
create unique index if not exists recurring_expenses_name_start_once on public.recurring_expenses
  (household_id, lower(regexp_replace(btrim(description), '\s+', ' ', 'g')), anchor_date) where is_active;
create unique index if not exists household_expenses_bill_name_once on public.household_expenses
  (household_id, lower(regexp_replace(btrim(description), '\s+', ' ', 'g')), spent_on) where recurring_id is not null;
