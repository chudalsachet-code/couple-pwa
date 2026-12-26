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

