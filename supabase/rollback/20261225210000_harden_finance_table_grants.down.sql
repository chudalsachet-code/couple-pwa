-- Disable client access without dropping or deleting any financial records.
REVOKE ALL ON TABLE public.recurring_expenses, public.household_expense_categories,
  public.household_loans, public.household_loan_repayments FROM PUBLIC, anon, authenticated;
