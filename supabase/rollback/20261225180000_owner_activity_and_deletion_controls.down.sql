-- Revoke the new owner activity surface. Keep the audit rows as a non-destructive record.
drop function if exists public.owner_delete_household(uuid,text);
drop function if exists public.owner_activity_log(integer,timestamptz);
do $$
declare t text;
begin
  foreach t in array array[
    'households','household_members','shifts','household_expenses','recurring_expenses',
    'shopping_items','reminders','calendar_events','events','household_chat_messages',
    'household_chat_threads','household_expense_categories','household_notes',
    'household_invites','account_signup_requests','shift_history','app_errors','app_feedback','app_announcements','account_approvers','member_profiles','push_subscriptions','household_chat_push_deliveries','reminder_push_deliveries'
  ] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('drop trigger if exists app_activity_capture on public.%I', t);
    end if;
  end loop;
end $$;
drop function if exists public.capture_app_activity();
revoke all on public.app_activity_log from public, anon, authenticated;
drop policy if exists app_activity_log_owner_read on public.app_activity_log;
-- Intentionally retain the audit table and rows for investigation/recovery.
