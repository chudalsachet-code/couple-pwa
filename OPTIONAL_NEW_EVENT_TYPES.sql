-- OPTIONAL — only needed if saving a new event type (Plan, Personal, Travel, Birthday, Other)
-- fails in the app with a message mentioning "check constraint" / "entry_type".
-- Nothing here changes or deletes any existing row.

-- STEP 1 (read-only): see which constraints exist on public.shifts.
SELECT conname, contype, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.shifts'::regclass;

-- STEP 2: run ONLY if STEP 1 shows a CHECK (contype = 'c') that mentions entry_type.
-- It replaces that check with one that also allows the new types.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.shifts'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%entry_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.shifts DROP CONSTRAINT %I', r.conname);
  END LOOP;
  ALTER TABLE public.shifts ADD CONSTRAINT shifts_entry_type_check
    CHECK (entry_type IN ('Shift','Event','Appointment','Plan','Personal','Travel','Birthday','Other'));
END $$;
