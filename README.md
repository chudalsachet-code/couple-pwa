# Couple PWA – Supabase Web Push sender

This is a backend-only Edge Function. It does not modify the PWA frontend.

## Contents
- `supabase/functions/send-reminder-push/index.ts`
- `supabase/functions/send-reminder-push/deno.json`

## Required Edge Function secrets
The Supabase project provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Confirm these exist in the project environment.

Add these custom secrets:
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

`VAPID_SUBJECT` must be a real contact URI, preferably `mailto:you@your-real-domain` using an email address you control, or the app's real HTTPS origin. Do not use localhost or example values.

## Deploy
Using Supabase CLI from the project root:
`supabase functions deploy send-reminder-push`

Keep JWT verification enabled. Scheduled invocation must send the project's service-role JWT in the Authorization header.

## Important
Do not schedule this function until:
1. At least one real device subscription has been registered.
2. A manual test invocation has been successful.
3. The service worker has `push` and `notificationclick` handlers.
4. The frontend stores `endpoint`, `p256dh`, and `auth` against the authenticated user and household.

The function calls `claim_due_reminder_pushes()` and updates `reminder_push_deliveries`. It removes subscriptions returning HTTP 404/410 and leaves other failures retryable.

The VAPID keys must be the original key pair generated for this project. Never rotate just one key independently after devices subscribe.
