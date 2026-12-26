-- Records whether a regular bill costs the same each time or varies (electricity, water, Afterpay).
alter table public.recurring_expenses
  add column if not exists amount_type text not null default 'fixed'
  constraint recurring_expenses_amount_type_check check (amount_type in ('fixed','variable'));
