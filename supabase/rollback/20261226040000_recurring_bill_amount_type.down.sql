-- Drops the same/varies marker. Deploy the previous app version first: newer code writes this column.
alter table public.recurring_expenses drop column if exists amount_type;
