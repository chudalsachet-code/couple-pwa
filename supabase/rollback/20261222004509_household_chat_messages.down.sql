-- DESTRUCTIVE ROLLBACK: dropping this table deletes household chat history.
-- Do not run without explicit owner approval and a verified restorable database backup.
DO $$
BEGIN
  IF current_setting('app.allow_destructive_rollback', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Refusing to drop household_chat_messages: this deletes chat history. Obtain explicit approval and set app.allow_destructive_rollback=true.';
  END IF;
END
$$;

DROP TABLE IF EXISTS public.household_chat_messages;
