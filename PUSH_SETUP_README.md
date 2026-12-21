# Couple PWA Web Push registration patch

This patch adds a user-initiated device registration button and service-worker push display handlers.

## Before deploying the frontend

1. In Supabase Edge Function Secrets, copy the existing `VAPID_PUBLIC_KEY` value.
2. Open `js/config.js` and replace `PASTE_VAPID_PUBLIC_KEY_HERE` with that exact public key. Do not put the VAPID private key or service-role key in this file.
3. In Supabase SQL Editor, run `REGISTER_PUSH_DEVICE.sql`.
4. Deploy the changed frontend files to the same GitHub Pages/hosting source as the existing app:
   - `index.html`
   - `js/config.js`
   - `js/app.js`
   - `js/push.js` (new)
   - `sw.js`
5. Keep the existing Supabase anon/publishable key and project URL unchanged.

## Notification switch (on/off)

Run `UPDATE_PUSH_TOGGLE.sql` in Supabase SQL Editor once. This adds a secure function that lets each signed-in user remove only their own device subscription when they switch notifications off.

## Register the iPhone

1. On the iPhone, use Safari to open the deployed HTTPS site.
2. If the PWA is not already installed, use Share > Add to Home Screen.
3. Open the installed Home Screen app and sign in as Sachet.
4. Turn the **Alerts** switch on in the app header and allow notifications.
5. Wait for the success message.
6. Verify in Supabase SQL Editor:

```sql
select
  hm.role,
  count(ps.id) as registered_devices
from public.household_members hm
left join public.push_subscriptions ps
  on ps.household_id = hm.household_id
 and ps.user_id = hm.user_id
group by hm.role
order by hm.role;
```

The Sachet/admin row should show at least 1. Sandhya/member can remain 0 until her iPhone is registered.

## Important

- The frontend VAPID public key must exactly match the public key whose private key is stored in the Edge Function secrets.
- Never put `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, or `PUSH_CRON_SECRET` in frontend files.
- This patch registers devices and displays incoming push events. It does not schedule the Edge Function; scheduling is a separate next step after registration is verified.
- iPhone Web Push requires a Home Screen web app on supported iOS versions and notification permission granted by the user.
