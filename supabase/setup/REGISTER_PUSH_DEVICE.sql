-- Secure device registration: the caller cannot choose another user or household.
-- The function derives both from the authenticated Supabase session.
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
  v_user_id uuid := (select auth.uid());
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

  -- Replace a previous record for this same endpoint/user.
  DELETE FROM public.push_subscriptions
  WHERE user_id = v_user_id
    AND endpoint = p_endpoint;

  INSERT INTO public.push_subscriptions (
    household_id,
    user_id,
    endpoint,
    p256dh,
    auth,
    user_agent,
    created_at,
    updated_at
  ) VALUES (
    v_household_id,
    v_user_id,
    p_endpoint,
    p_p256dh,
    p_auth,
    p_user_agent,
    now(),
    now()
  )
  RETURNING id INTO v_subscription_id;

  RETURN v_subscription_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_my_push_subscription(text, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_my_push_subscription(text, text, text, text)
  TO authenticated;
