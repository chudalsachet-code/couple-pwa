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
