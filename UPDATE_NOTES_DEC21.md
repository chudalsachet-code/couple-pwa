# Couple PWA update — iPhone-inspired UI and shared Pay

## Included
- Pay rates and tax percentage now persist to the household-scoped `app_settings` table through Supabase, instead of only localStorage.
- Shared settings are loaded using the current household ID and refreshed through the existing `app_settings` realtime subscription.
- Added household-scoped shopping-item deletion with confirmation in the UI.
- Added a compact mobile header, red-tinted logout action, improved shopping-list layout, iOS-inspired surfaces/controls, subtle press transitions, and reduced-motion support.
- Existing roster time defaults remain 7:00 AM and 3:00 PM; time controls have improved mobile sizing.
- Service-worker cache version bumped to v23 so devices fetch the new files.

## Important database assumption
The existing `app_settings` table must permit the current household member to SELECT and INSERT/UPDATE the household's settings row under its RLS policies. The app code writes `household_id`, `key`, `value`, and `updated_at`, matching the existing implementation. No database migration is included.

## Deployment
Upload the contents of this folder to the same GitHub Pages repository/root currently hosting the PWA. Do not change Supabase Edge Function, Cron, Vault secrets, or push configuration. After deployment, close/reopen the installed PWA (or refresh twice) so the service worker activates v23.


## Roster and iPhone UI refinement
- Replaced the arrow-based shift time steppers with compact native hour/minute selectors and an AM/PM segmented control. Minutes can be selected in 5-minute increments.
- Put Type and Company / Label into a clear full-width vertical sequence; saved company chips wrap naturally into rows.
- Added a small grey marker beside calendar dates that have shift notes.
- Replaced the notification text button with a compact iOS-style switch. Turning it off removes the signed-in user's own endpoint and unsubscribes this device.
- Highlighted the signed-in name in the greeting and refined control spacing, colors, and transitions.
- Run `UPDATE_PUSH_TOGGLE.sql` once in Supabase SQL Editor to enable secure server-side removal when notifications are switched off.


## Additional roster and UX update
- Reworked start/end time entry into a single full-screen picker with all hours, 00/15/30/45 minutes, and AM/PM visible together. Edit shift uses the same picker.
- Same-user overlap errors now use a centered dismissible iPhone-style dialog.
- Company / Label can be edited in shift edit, with a full-width field to avoid colliding with Date.
- Calendar distinguishes Today from the selected date, resets selection to Today on refresh, and displays a mail icon for shift notes.
- Added optional local 16-day weather forecast and weather filter.
- Added next-shift banner, simplified calendar filters, and softened the Adding as badge using the user's blue/pink accent.
- Shopping heading simplified; reminder date/time input constrained to its card; AI layout spacing refined.
- Added separate household signup flow. Run ENABLE_PRIVATE_HOUSEHOLD_SIGNUP.sql before inviting others.
- Added per-person/per-company pay frequency settings with reference payday anchoring and upcoming payday/period estimates.
