-- DESTRUCTIVE ROLLBACK: this removes queued household chat push delivery rows.
-- Do not run without explicit owner approval and a verified restorable database backup.
DO $$
BEGIN
  IF current_setting('app.allow_destructive_rollback', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Refusing to drop household_chat_push_deliveries: this deletes queued delivery history. Obtain explicit approval and set app.allow_destructive_rollback=true.';
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.claim_due_household_chat_pushes();
DROP TRIGGER IF EXISTS enqueue_household_chat_push_deliveries_after_insert ON public.household_chat_messages;
DROP FUNCTION IF EXISTS public.enqueue_household_chat_push_deliveries();
DROP TABLE IF EXISTS public.household_chat_push_deliveries;
