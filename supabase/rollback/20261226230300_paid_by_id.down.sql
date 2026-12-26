-- Rollback for 20261226230300_paid_by_id.sql
-- Drops the paid_by_id columns and their indexes. The paid_by names are
-- untouched and the frontend falls back to name matching (and retries
-- writes without the id), so the app keeps working. Note the stored ids
-- are lost; re-applying the migration re-derives them from names where
-- exactly one current member matches, which cannot recover ids for
-- renamed or deleted members.

drop index if exists public.household_expenses_household_paid_by_id_idx;
alter table public.household_expenses drop column if exists paid_by_id;

do $$
begin
  if to_regclass('public.recurring_expenses') is not null then
    drop index if exists public.recurring_expenses_household_paid_by_id_idx;
    alter table public.recurring_expenses drop column if exists paid_by_id;
  end if;
end $$;
