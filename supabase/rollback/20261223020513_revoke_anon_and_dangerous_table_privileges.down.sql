-- Restore the table privileges observed immediately before this migration.
-- This rollback intentionally reintroduces the broader grants and should only be
-- used as part of a reviewed emergency rollback.

GRANT ALL PRIVILEGES ON TABLE
  public.account_signup_requests,
  public.app_settings,
  public.household_expenses,
  public.households,
  public.reminders,
  public.shift_history,
  public.shifts,
  public.shopping_items
TO anon;

GRANT REFERENCES, TRIGGER, TRUNCATE ON TABLE
  public.account_signup_requests,
  public.app_settings,
  public.household_chat_messages,
  public.household_expenses,
  public.households,
  public.reminders,
  public.shift_history,
  public.shifts,
  public.shopping_items
TO authenticated;
