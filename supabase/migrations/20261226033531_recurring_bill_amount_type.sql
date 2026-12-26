alter table public.recurring_expenses
  add column if not exists amount_type text not null default 'fixed'
  constraint recurring_expenses_amount_type_check check (amount_type in ('fixed','variable'));
