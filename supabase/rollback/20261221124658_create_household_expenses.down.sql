-- DESTRUCTIVE ROLLBACK: this removes public.household_expenses and all expense rows.
-- Do not run without explicit owner approval and a verified restorable database backup.
-- Set app.allow_destructive_rollback = 'true' in this session only after approval.
DO $$
BEGIN
  IF current_setting('app.allow_destructive_rollback', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Refusing to drop household_expenses: this deletes all expense records. Obtain explicit approval and set app.allow_destructive_rollback=true.';
  END IF;
END
$$;

DROP TABLE IF EXISTS public.household_expenses;
