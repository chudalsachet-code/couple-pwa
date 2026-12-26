# Our Roster — Household PWA

A household roster and planning app hosted as a static PWA (GitHub Pages), using Supabase for authentication,
household-scoped data, realtime sync and push reminders.

## Features
- Shared roster, shifts, calendar events, notes and company labels (with optional local weather)
- Pay estimates per company (weekday / weekend / public-holiday rates), pay cycles and tax view
- AI assistant (Gemini via a Supabase Edge Function) including roster-photo import
- Household chat and AI messages are deleted after 2 days
- Shopping list, shared expenses, history and reminders with Web Push
- Household isolation through Supabase Row Level Security, with admin approval for new accounts

## Layout
| Path | What it is |
|---|---|
| `index.html`, `*.css` (`styles`, `pay`, `ai`, `*-refresh`, `home`, `theme`, `ios`, `luxe`, `mobile`, `sunlit`, `themes`) | App shell and styles, loaded in that order — later sheets intentionally override earlier ones |
| `js/` | App code (`db.js` is the only file that talks to Supabase tables) |
| `js/vendor/` | Pinned third-party library (supabase-js 2.95.0), served locally — no CDN |
| `sw.js`, `manifest.json`, `icons/` | PWA service worker, manifest and PNG icons |
| `supabase/functions/` | Edge Functions (`gemini-proxy` source is deployed as `dynamic-processor`; also `send-reminder-push`, `weekly-briefing`, `owner-delete-user`, `delete-account`) |
| `supabase/migrations/` | Database changes in order — merged does not always mean applied; see production status below |
| `supabase/rollback/` | A `.down.sql` reversing each migration (best-effort, marked in-file; run in reverse order) |
| `supabase/config.toml` | Documents the production Edge Function JWT settings (only `weekly-briefing` has JWT off) |
| `supabase/setup/` | Original one-off setup scripts (kept for reference / rebuilding a project) |
| `docs/` | Setup guides (`PUSH_SETUP.md`, `AI_PROXY_SETUP.md`), the audit, and archived old notes |

## Deploying
1. Push to the branch GitHub Pages serves. The service worker cache name in `sw.js` (`couple-pwa-vNN`) must be
   bumped whenever app files change so installed copies pick up the update.
2. `js/config.js` holds only the Supabase URL, the publishable (anon) key and the VAPID **public** key.
   Never put a service-role key, Gemini key or VAPID private key in the repository.
3. Secrets (`GEMINI_API_KEY`, `VAPID_PRIVATE_KEY`, …) live in Supabase → Edge Functions → Secrets.

## Repo cleanup: untrack `supabase/.temp/`
`.gitignore` already covers `supabase/.temp/` (Supabase CLI local state), but
files committed before that rule stay tracked until removed from the index.
Someone with push access should run once, then commit the result:

```sh
git rm -r --cached supabase/.temp
git commit -m "Stop tracking supabase/.temp CLI state"
```

`--cached` keeps the local files on disk; only Git stops tracking them.

## Database changes
Add a new file to `supabase/migrations/` (timestamp prefix), apply it, and add a matching `.down.sql` to
`supabase/rollback/`. Prefer additive changes; never drop tables or user data.

## Known limits
- Public holiday pay estimates include published Victorian statewide dates for 2026–2028. The 2028 AFL Grand Final Friday is omitted until the schedule is published; council-specific substitute days are not modelled.
- Supabase Auth leaked-password protection is unavailable on the current Free plan; revisit after a plan upgrade.
- Do not reset/replay production migrations while the documented Dashboard/manual schema drift remains unreconciled. See `docs/MIGRATION_RECONCILIATION.md`.
- Run the lightweight regression suite with `node --test tests/*.test.js` (also run by GitHub Actions).
See `docs/AUDIT_2026-12.md` for the full list of findings and what is still open.

## Production status (26 Dec 2026)
Per `docs/SUPABASE_PRODUCTION_RECONCILIATION_2026-12-26.md`: push-retry backoff migration
`20261226044407` is applied, `send-reminder-push` v8 is deployed (JWT on), and the household-invite
migration ledger was repaired. The AI rate-limit hardening migration (`20261226055000`) was then
applied and verified the same day (see `docs/NEXT_SUPABASE_STEPS.md`); `weekly-briefing` / `owner-delete-user` / `dynamic-processor` were unchanged by that
release, and a full schema baseline dump is still missing. Remaining user actions are listed in
`docs/NEXT_SUPABASE_STEPS.md`. Never bulk-push/replay migrations while drift is unreconciled.


## Household owner member management

Household `household_members.role = 'admin'` is the household-owner role. It is separate from `account_approvers`, which remains app-wide administration only. Household owners can transfer ownership or remove a member from their own household through server-authorized RPCs. Removing membership does not delete the person's Supabase Auth account or affect data in other households. See [Household owner management](docs/HOUSEHOLD_OWNER_MANAGEMENT.md) for authorization, migration, rollback and deployment details.
