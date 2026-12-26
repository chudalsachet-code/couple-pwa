-- Record who paid by member id, not only by display name.
--
-- household_expenses.paid_by (and recurring_expenses.paid_by) is a display
-- name. Renaming a member rewrites some rows, two members can share a name,
-- and settle-up had to guess the payer by matching names. paid_by_id stores
-- the member's user id alongside the name: the name stays for display and
-- as the fallback for older rows, the id is authoritative when present.
--
-- Additive and idempotent:
--   * nullable column, on delete set null (a deleted member's expenses keep
--     their paid_by name for display),
--   * best-effort backfill only where exactly one current household member
--     matches the stored name (ambiguous or former-member names stay null
--     and keep using the name fallback),
--   * the frontend writes/reads the id but retries without it when this
--     migration has not been applied yet, so it is safe to ship first.

alter table public.household_expenses
  add column if not exists paid_by_id uuid
    references auth.users(id) on delete set null;

create index if not exists household_expenses_household_paid_by_id_idx
  on public.household_expenses (household_id, paid_by_id);

update public.household_expenses e
  set paid_by_id = m.user_id
  from public.household_members m
  where e.paid_by_id is null
    and m.household_id = e.household_id
    and lower(btrim(coalesce(m.display_name, ''))) = lower(btrim(e.paid_by))
    and (select count(*) from public.household_members m2
         where m2.household_id = e.household_id
           and lower(btrim(coalesce(m2.display_name, ''))) = lower(btrim(e.paid_by))) = 1;

-- Regular bills carry the same payer; keep their id too so marking a bill
-- paid records the right member even after a rename. Guarded in case the
-- recurring schema has not been applied in some environment.
do $$
begin
  if to_regclass('public.recurring_expenses') is not null then
    alter table public.recurring_expenses
      add column if not exists paid_by_id uuid
        references auth.users(id) on delete set null;
    create index if not exists recurring_expenses_household_paid_by_id_idx
      on public.recurring_expenses (household_id, paid_by_id);
    update public.recurring_expenses r
      set paid_by_id = m.user_id
      from public.household_members m
      where r.paid_by_id is null
        and m.household_id = r.household_id
        and lower(btrim(coalesce(m.display_name, ''))) = lower(btrim(r.paid_by))
        and (select count(*) from public.household_members m2
             where m2.household_id = r.household_id
               and lower(btrim(coalesce(m2.display_name, ''))) = lower(btrim(r.paid_by))) = 1;
  end if;
end $$;
