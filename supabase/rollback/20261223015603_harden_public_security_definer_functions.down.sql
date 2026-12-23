-- Restore the pre-20261223120000 function security modes and table grants.
-- This rollback intentionally leaves the private schema in place if other objects
-- have since been added to it; the two helper functions created by the up migration
-- are removed after the public functions no longer depend on them.

CREATE OR REPLACE FUNCTION public.is_account_approver()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.account_approvers aa WHERE aa.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_household_member(target_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    WHERE hm.household_id = target_household_id
      AND hm.user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.register_my_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_household_id uuid;
  v_subscription_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF COALESCE(trim(p_endpoint), '') = ''
     OR COALESCE(trim(p_p256dh), '') = ''
     OR COALESCE(trim(p_auth), '') = '' THEN
    RAISE EXCEPTION 'Incomplete push subscription';
  END IF;

  SELECT hm.household_id
    INTO v_household_id
  FROM public.household_members hm
  WHERE hm.user_id = v_user_id
  ORDER BY hm.created_at
  LIMIT 1;

  IF v_household_id IS NULL THEN
    RAISE EXCEPTION 'No household membership found';
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE user_id = v_user_id
    AND endpoint = p_endpoint;

  INSERT INTO public.push_subscriptions (
    household_id, user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at
  ) VALUES (
    v_household_id, v_user_id, p_endpoint, p_p256dh, p_auth, p_user_agent, now(), now()
  )
  RETURNING id INTO v_subscription_id;

  RETURN v_subscription_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_my_push_subscription(p_endpoint text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_deleted integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF COALESCE(trim(p_endpoint), '') = '' THEN
    RAISE EXCEPTION 'Push endpoint is required';
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE user_id = v_user_id
    AND endpoint = p_endpoint;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

DROP FUNCTION IF EXISTS private.is_account_approver();
DROP FUNCTION IF EXISTS private.is_household_member(uuid);
REVOKE USAGE ON SCHEMA private FROM authenticated;

-- Restore the exact role grants observed before the up migration.
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
  ON TABLE public.household_members TO anon;
GRANT DELETE, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
  ON TABLE public.household_members TO authenticated;
GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE
  ON TABLE public.push_subscriptions TO anon, authenticated;

REVOKE ALL ON FUNCTION public.is_account_approver() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_household_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.register_my_push_subscription(text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_my_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_account_approver() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_household_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_my_push_subscription(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_my_push_subscription(text) TO authenticated;
