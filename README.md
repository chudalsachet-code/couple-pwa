# Our Roster — Household PWA

A household roster and planning app hosted as a static PWA, using Supabase for authentication and household-scoped data.

## Main features
- Shared roster, shifts, calendar, notes and company labels
- Pay rates and per-person/per-company pay frequency tracking
- AI assistant, shopping list, history and shared reminders
- Supabase-backed household isolation and device push notifications
- Optional local weather forecast in the roster calendar (browser location permission required)

## Deployment
1. Upload the project files to the GitHub Pages repository.
2. Keep `js/config.js` configured with the Supabase project URL and publishable/anon key. Never put a service-role key in frontend files.
3. Existing households continue using their current membership and RLS policies.
4. To enable homepage account creation for additional independent households, run `ENABLE_PRIVATE_HOUSEHOLD_SIGNUP.sql` once in the Supabase SQL Editor.
5. Check `DEPLOY_NOTES.txt` and `PUSH_SETUP_README.md` for push-notification deployment requirements.

New accounts create a private household on first sign-in. Each household's data and local fallback cache are isolated by household ID.
