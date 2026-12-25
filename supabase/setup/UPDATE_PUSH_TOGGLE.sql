-- Allows each signed-in user to switch push notifications off for this device.
-- Safe to run more than once. It only removes the caller's own matching endpoint.
CREATE OR REPLACE FUNCTION public.unregister_my_push_subscription(p_endpoint text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (select auth.uid());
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

REVOKE ALL ON FUNCTION public.unregister_my_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_my_push_subscription(text) TO authenticated;
