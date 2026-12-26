-- Add bounded exponential backoff to reminder and household-chat push deliveries.
-- Existing rows receive NULL and remain immediately eligible, preserving current behaviour
-- for any delivery already pending or failed at deployment time.

ALTER TABLE public.reminder_push_deliveries
  ADD COLUMN next_attempt_at timestamptz;

ALTER TABLE public.household_chat_push_deliveries
  ADD COLUMN next_attempt_at timestamptz;

CREATE INDEX reminder_push_deliveries_retry_idx
  ON public.reminder_push_deliveries (next_attempt_at, created_at)
  WHERE status IN ('pending', 'failed');

CREATE INDEX household_chat_push_deliveries_retry_idx
  ON public.household_chat_push_deliveries (next_attempt_at, created_at)
  WHERE status IN ('pending', 'failed');

CREATE OR REPLACE FUNCTION public.claim_due_reminder_pushes()
RETURNS TABLE(
  delivery_id uuid, reminder_id uuid, subscription_id uuid,
  endpoint text, p256dh text, auth text, title text, description text,
  remind_at timestamptz, attempts integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  INSERT INTO public.reminder_push_deliveries AS existing
    (reminder_id, subscription_id, status, attempts, created_at, updated_at)
  SELECT r.id, ps.id, 'pending', 0, now(), now()
  FROM public.reminders AS r
  JOIN public.household_members AS hm ON hm.household_id = r.household_id
  JOIN public.push_subscriptions AS ps
    ON ps.household_id = r.household_id AND ps.user_id = hm.user_id
  WHERE lower(trim(r.status)) = 'pending'
    AND r.remind_at <= now()
    AND r.push_sent_at IS NULL
    AND (
      lower(trim(coalesce(r.for_person, 'both'))) = 'both'
      OR (hm.display_name IS NOT NULL AND lower(trim(r.for_person)) = lower(trim(hm.display_name)))
      OR (hm.display_name IS NULL AND lower(trim(r.for_person)) = 'sachet' AND lower(trim(hm.role)) = 'admin')
      OR (hm.display_name IS NULL AND lower(trim(r.for_person)) = 'sandhya' AND lower(trim(hm.role)) = 'member')
    )
  ON CONFLICT (reminder_id, subscription_id) DO NOTHING;

  RETURN QUERY
  WITH candidates AS (
    SELECT d.id
    FROM public.reminder_push_deliveries AS d
    JOIN public.reminders AS r ON r.id = d.reminder_id
    WHERE lower(trim(r.status)) = 'pending'
      AND r.remind_at <= now()
      AND r.push_sent_at IS NULL
      AND d.attempts < 5
      AND (
        (d.status IN ('pending', 'failed')
          AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= statement_timestamp()))
        OR (d.status = 'processing' AND d.locked_until <= now())
      )
    ORDER BY r.remind_at, d.created_at
    LIMIT 100
    FOR UPDATE OF d SKIP LOCKED
  ), claimed AS (
    UPDATE public.reminder_push_deliveries AS d
    SET status = 'processing', locked_until = now() + interval '5 minutes',
        attempts = d.attempts + 1, updated_at = now()
    FROM candidates AS c
    WHERE d.id = c.id
    RETURNING d.id AS delivery_id, d.reminder_id AS reminder_id,
              d.subscription_id AS subscription_id, d.attempts AS attempts
  )
  SELECT c.delivery_id, r.id, ps.id, ps.endpoint, ps.p256dh, ps.auth,
         r.title, r.description, r.remind_at, c.attempts
  FROM claimed AS c
  JOIN public.reminders AS r ON r.id = c.reminder_id
  JOIN public.push_subscriptions AS ps ON ps.id = c.subscription_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.claim_due_household_chat_pushes()
RETURNS TABLE(
  delivery_id uuid, message_id uuid, subscription_id uuid,
  endpoint text, p256dh text, auth text, sender_name text, attempts integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH candidates AS (
    SELECT d.id
    FROM public.household_chat_push_deliveries AS d
    WHERE d.attempts < 5
      AND (
        (d.status IN ('pending', 'failed')
          AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= statement_timestamp()))
        OR (d.status = 'processing' AND d.locked_until <= now())
      )
    ORDER BY d.created_at
    LIMIT 100
    FOR UPDATE OF d SKIP LOCKED
  ), claimed AS (
    UPDATE public.household_chat_push_deliveries AS d
    SET status = 'processing', locked_until = now() + interval '5 minutes',
        attempts = d.attempts + 1, updated_at = now()
    FROM candidates AS c
    WHERE d.id = c.id
    RETURNING d.id AS delivery_id, d.message_id, d.subscription_id,
              d.household_id, d.attempts
  )
  SELECT c.delivery_id, c.message_id, c.subscription_id,
         ps.endpoint, ps.p256dh, ps.auth,
         coalesce(nullif(btrim(sender.display_name), ''), 'A household member')::text,
         c.attempts
  FROM claimed AS c
  JOIN public.household_chat_messages AS m ON m.id = c.message_id
  JOIN public.push_subscriptions AS ps ON ps.id = c.subscription_id
  LEFT JOIN LATERAL (
    SELECT hm.display_name
    FROM public.household_members AS hm
    WHERE hm.household_id = c.household_id AND hm.user_id = m.sender_id
    LIMIT 1
  ) AS sender ON true;
END;
$function$;
