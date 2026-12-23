-- Harden client-facing SECURITY DEFINER functions without breaking existing RPC contracts.
-- Privileged lookups live in a non-exposed schema; public RPC wrappers run as INVOKER.
-- Push registration RPCs run as INVOKER and rely on the existing per-user RLS policy.

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.is_account_approver()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.account_approvers aa
    WHERE aa.user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.is_household_member(target_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.household_members hm
    WHERE hm.household_id = target_household_id
      AND hm.user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION private.is_account_approver() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_household_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_account_approver() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_household_member(uuid) TO authenticated;

-- Preserve the public RPC names used by the current client and RLS policies,
-- but make the exposed functions SECURITY INVOKER.
CREATE OR REPLACE FUNCTION public.is_account_approver()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.is_account_approver();
$$;

CREATE OR REPLACE FUNCTION public.is_household_member(target_household_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT private.is_household_member(target_household_id);
$$;

REVOKE ALL ON FUNCTION public.is_account_approver() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_household_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_account_approver() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_household_member(uuid) TO authenticated;

-- These RPCs only mutate the caller's own subscription. SECURITY INVOKER
-- makes the existing push_subscriptions RLS policy the final authority.
CREATE OR REPLACE FUNCTION public.register_my_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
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
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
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

REVOKE ALL ON FUNCTION public.register_my_push_subscription(text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_my_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_my_push_subscription(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_my_push_subscription(text) TO authenticated;

-- Anonymous clients never need membership or push-subscription table access.
REVOKE ALL ON TABLE public.household_members FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.push_subscriptions FROM PUBLIC, anon, authenticated;

-- The authenticated app reads membership and manages only its own push records.
GRANT SELECT ON TABLE public.household_members TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.push_subscriptions TO authenticated;
