-- Recovered verbatim from supabase_migrations.schema_migrations on 2026-12-26.
-- Archive/provenance copy only. This directory is NOT an active Supabase migrations directory.
-- Do not replay this file against production.

-- Restrict the newly created finance tables to the minimum authenticated privileges.
-- Supabase default privileges can include TRUNCATE/REFERENCES/TRIGGER, which bypass RLS or
-- expand the table surface; RLS is not a substitute for least-privilege SQL grants.
DO $grants$
BEGIN
  REVOKE ALL ON TABLE public.recurring_expenses, public.household_expense_categories,
    public.household_loans, public.household_loan_repayments FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.recurring_expenses TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON TABLE public.household_expense_categories TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.household_loans TO authenticated;
  GRANT SELECT, INSERT, DELETE ON TABLE public.household_loan_repayments TO authenticated;
END;
$grants$;

