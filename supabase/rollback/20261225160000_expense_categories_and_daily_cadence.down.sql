-- Non-destructive rollback: retain memorized household categories and anchor dates.
-- These records are user-entered history. Revoke client access to the new category feature
-- while retaining the data for a safe forward migration.
revoke all on public.household_expense_categories from authenticated, anon, public;
-- Keep the expanded billing-cycle constraint if any daily records exist; otherwise restore
-- the earlier supported cycle set.
do $$
begin
  if not exists (select 1 from public.recurring_expenses where billing_cycle = 'daily') then
    alter table public.recurring_expenses drop constraint if exists recurring_expenses_billing_cycle_check;
    alter table public.recurring_expenses add constraint recurring_expenses_billing_cycle_check
      check (billing_cycle in ('weekly','fortnightly','monthly','quarterly','yearly'));
  end if;
end $$;
-- anchor_date and category rows are intentionally retained; dropping them would destroy data.
