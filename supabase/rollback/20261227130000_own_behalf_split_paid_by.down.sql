-- Emergency rollback only: removes the own-behalf triggers/functions.
drop trigger if exists enforce_own_behalf_expense on public.household_expenses;
drop trigger if exists enforce_own_reminder on public.reminders;
do $$
begin
  if to_regclass('public.recurring_expenses') is not null then
    execute 'drop trigger if exists enforce_own_behalf_recurring on public.recurring_expenses';
  end if;
end $$;
drop function if exists public.enforce_own_behalf_expense();
drop function if exists public.enforce_own_behalf_recurring();
drop function if exists public.enforce_own_reminder();
