-- Installment plans on recurring_expenses: a regular bill with a finish line.
-- amount stays "each payment"; total_amount is the whole plan.
-- Additive + idempotent. Existing bills default to kind='bill'.
alter table public.recurring_expenses
  add column if not exists kind text not null default 'bill',
  add column if not exists total_amount numeric(12,2),
  add column if not exists payments_total int,
  add column if not exists payments_made int not null default 0;

alter table public.recurring_expenses
  drop constraint if exists recurring_expenses_kind_check;
alter table public.recurring_expenses
  add constraint recurring_expenses_kind_check check (kind in ('bill', 'installment'));

alter table public.recurring_expenses
  drop constraint if exists recurring_expenses_installment_check;
alter table public.recurring_expenses
  add constraint recurring_expenses_installment_check check (
    kind = 'bill'
    or (
      total_amount is not null and total_amount > 0
      and payments_total is not null and payments_total >= 1
      and payments_made >= 0 and payments_made <= payments_total
      and billing_cycle in ('daily', 'weekly', 'fortnightly', 'monthly')
    )
  );

-- Backfill plans created before this migration (plan data was encoded in a
-- hidden description suffix), then strip the suffix.
update public.recurring_expenses
set kind = 'installment',
    total_amount = (regexp_match(description, '\[\[inst:(\d+):(\d+):(\d+)\]\]\s*$'))[1]::numeric / 100,
    payments_total = (regexp_match(description, '\[\[inst:(\d+):(\d+):(\d+)\]\]\s*$'))[2]::int,
    payments_made = (regexp_match(description, '\[\[inst:(\d+):(\d+):(\d+)\]\]\s*$'))[3]::int,
    description = btrim(regexp_replace(description, '\s*\[\[inst:\d+:\d+:\d+\]\]\s*$', ''))
where description ~ '\[\[inst:\d+:\d+:\d+\]\]\s*$'
  and kind = 'bill';
