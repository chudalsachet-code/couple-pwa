create index if not exists shifts_household_date_idx on public.shifts (household_id, shift_date);
create index if not exists shopping_items_household_idx on public.shopping_items (household_id, created_at);
create index if not exists shift_history_household_created_idx on public.shift_history (household_id, created_at desc);
create index if not exists household_members_user_idx on public.household_members (user_id);
create index if not exists households_created_by_idx on public.households (created_by);
create index if not exists reminders_created_by_idx on public.reminders (created_by);
create index if not exists household_expenses_created_by_idx on public.household_expenses (created_by);
create index if not exists reminder_push_deliveries_subscription_idx on public.reminder_push_deliveries (subscription_id);
