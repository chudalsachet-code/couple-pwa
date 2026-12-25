# Repository audit follow-up — 26 December 2026

Repository: `chudalsachet-code/couple-pwa`  
Base reviewed: `main` at `473a827e6edf5ffe8f30b3f18948bcca426eb60f`  
Scope: repository inventory, application boot path, roster/weather, AI robot loading, responsive CSS cascade, service worker, offline queue, auth/suspension guard, Edge Function source, migration/rollback inventory, and automated tests.

## Repository inventory

The main branch contains 175 tracked files at the time of review, including 56 JavaScript files, 10 CSS files, 25 Node test files, 31 SQL migrations, five Supabase Edge Function directories, and four large GLB robot assets. The project has no package.json-based bundler/build pipeline; the app is a static PWA with ordered classic scripts and a service worker.

## Changes in this follow-up branch

| Finding | Risk / impact | Change |
|---|---|---|
| Service-worker registration and `navigator.serviceWorker.ready` were awaited inside `bootApp()`, with up to 10 seconds of bounded waiting before the selected tab could render. | A slow install, cache or browser worker could make sign-in look stalled even though the app itself was usable. | Moved registration/update detection into a background task. Kept bounded timeouts and the existing update/reload behaviour. |
| Shared `app_settings` hydration was awaited before the first tab. | Slow Supabase settings reads delayed the initial screen. | First paint now uses locally cached/default settings; a background sync refreshes the selected page when it completes, unless the user is editing. |
| Push notification initialization awaited service-worker readiness for up to five seconds. | Optional push status delayed the first screen. | Push setup now runs after the first tab during idle work. |
| `ios.css` loaded after `ui-refresh.css` and constrained the whole app shell and tab views to 720px. | The earlier desktop width rule was overridden by the later iOS stylesheet; desktop still appeared narrow. | Added desktop overrides at the end of `ios.css`, preserving the 720px/mobile-first rules below 900px. |
| The suspension UX guard retained a page-lifetime `stopped` flag after local sign-out. | A second account signing in on the same page could skip its client-side suspension check. | Reset the guard on `SIGNED_OUT` and before checking a new `SIGNED_IN` session. Database RLS/triggers remain authoritative. |
| Two workflows ran the same Node test command on main pushes and pull requests. | Duplicate CI runs and unnecessary minutes. | Removed the duplicate `node-tests.yml`; `javascript-tests.yml` remains the canonical syntax + test workflow. |
| The Edge Function CI workflow did not type-check `owner-delete-user`. | A server-only administrative function could drift without CI type checking. | Added `owner-delete-user/index.ts` to Deno checks. |

## Previously merged performance changes retained

- External classic app scripts use `defer` while retaining document order.
- Roster hydration does not await weather/geolocation; weather refresh updates only its own card.
- Large 3D picker previews are deferred until the picker is visible.
- Service-worker cache version is `couple-pwa-v82`.
- Installed app orientation is not locked to portrait.

## Security review notes

- `js/config.js` contains the Supabase URL, publishable/anon client key and VAPID public key only. No service-role key or Gemini private key is present in the frontend configuration.
- `delete-account` uses the caller's bearer token and anon key to call the self-service `delete_my_account` RPC; it does not use a service-role key.
- `owner-delete-user` does use `SUPABASE_SERVICE_ROLE_KEY`, but only in the Edge Function runtime. The source first validates the caller token, requires `is_account_approver() === true`, requires a matching target email, and prevents deletion of the last app owner or sole household admin. The service key must remain an Edge Function secret and must never be copied to frontend code.
- `send-reminder-push` and `weekly-briefing` use service-role access server-side for scheduled work. Their secrets must remain server-side.
- No SQL migration was applied and no production data, account, RLS policy, secret, or Edge Function deployment was changed by this audit.
- The repository history documents a known production migration-history/manual-DDL drift. Do not bulk replay migrations, reset production, or run `supabase db push` until the forward-only baseline strategy is reviewed.

## Migration / rollback inventory

There are 31 migration files and 29 matching rollback files. Two migrations have no down file:

- `20261223090000_secure_household_invites`
- `20261225073320_enforce_suspended_account_access`

These are not automatically application bugs, but they are a rollback/documentation gap. No speculative down SQL was generated: the invite migration replaces an auth-user trigger function and security grants; the suspension migration installs restrictive RLS policies and write triggers across every RLS-enabled public table. A safe rollback needs the exact pre-migration function/policy state and should be reviewed against the actual production schema before use.

The later `20261225200000_expense_idempotency_and_household_loans` migration explicitly reapplies the suspension policy/trigger guard to the then-existing RLS-enabled public tables, including newer household tables. This was checked in source; production schema state was not queried in this pass.

## Dependency and deployment observations

- The static app has no bundler or dependency lockfile. Vendor Supabase JS is locally vendored and pinned to 2.95.0.
- `weekly-briefing/index.ts` currently imports `npm:@supabase/supabase-js@2` and `npm:@portable/web-push@latest`; floating versions reduce reproducibility. They were not changed without confirming the exact intended package versions and deployment lock state.
- Edge Function deployment settings (including per-function JWT verification) and current deployed source parity were not independently verified in this repository-only pass.
- The service worker uses a bounded best-effort shell cache and does not cache cross-origin requests. Large GLB assets are not precached during install.

## UI/UX and performance review

- The app already has separate Home, Roster, Pay, Shopping, Expenses, History, Reminders and Admin views; the roster has a wide-screen calendar/day-panel layout at desktop breakpoints.
- The 720px cap in the later iOS stylesheet was the key cascade issue corrected here.
- CSS files were not merged. They contain ordered, overlapping overrides (including the iOS-specific layer); concatenating or deleting them without visual snapshots and browser regression checks is more likely to create layout regressions than improve runtime speed.
- Four robot GLB assets are large and remain a major optional network/parse cost. Lazy picker previews reduce unnecessary work, but actual asset compression/texture optimisation requires a 3D asset pipeline and visual comparison to preserve the robot appearance and animation.
- No actual iPhone Safari, iPad, desktop browser, VoiceOver, push-delivery, or signed-in multi-device test was available during this pass. The responsive CSS and logic were source-reviewed, not represented as device-verified.

## Automated validation

The existing Node suite passed on the preceding merged main commit (141 tests, 0 failures). This follow-up adds regression checks for non-blocking startup, desktop cascade overrides, and suspension guard recovery. The pull request CI is the acceptance gate for these additional tests and the Deno function check.

## Explicitly not changed

- Supabase tables, RLS policies, grants, triggers, migrations applied to production, or live user data.
- Auth provider settings, Edge Function secrets, VAPID keys, Gemini keys, or deployed function configuration.
- Household pay visibility. Pay rates and pay-cycle settings remain shared as previously requested.
- Offline queue semantics, AI write execution, shift overlap rules, or the four robot model assets.


## Follow-up verification — 26 December 2026 (after PRs #90 and #91)

This addendum supersedes time-sensitive observations above where noted. The original audit remains a record of the earlier review point.

### Current repository state

- Reviewed current `main` at `9cd8763aa5b777b844ec25bd815019e859efd672`.
- PR #90, [Pause robot rendering when idle](https://github.com/chudalsachet-code/couple-pwa/pull/90), is merged. The renderer now stops scheduling frames when the launcher is offscreen, the document is hidden, reduced motion is requested, the AI chat is open, or the robot is being dragged; it resumes when the relevant state permits. The existing model assets and animation clips were not changed.
- PR #91, [Pin Edge Function dependencies](https://github.com/chudalsachet-code/couple-pwa/pull/91), is merged. Both push functions now use exact versions of `@portable/web-push@0.2.0` and `@supabase/supabase-js@2.95.0`; the weekly briefing has its own Deno import map. A regression test guards against floating or major-only dependency versions.
- The main-branch JavaScript test workflow and Supabase Edge Function type-check workflow for `9cd8763` both completed successfully. This confirms CI source checks only; it does not confirm live Edge Function deployment or real-device behaviour.
- The prior report's statement that `weekly-briefing` still used floating `@latest` / `@2` imports is now superseded by PR #91.

### Remaining limitations and safe next actions

- **Production deployment not performed:** Edge Function source was merged, but no function was deployed to the live Supabase project. Deployment settings, JWT verification configuration, cron invocation, and live secret availability were not inspected or changed.
- **Migration rollback gap remains:** `20261223090000_secure_household_invites` replaces the auth-user signup trigger function and invite grants; `20261225073320_enforce_suspended_account_access` creates restrictive RLS policies and write triggers across the then-existing RLS-enabled public tables. The exact pre-migration state is not established by repository files alone. No speculative down migrations were added.
- **Robot asset size remains:** The four committed GLB assets total 44,129,332 bytes (about 42.1 MiB): `3d-robot-toy (1).glb` (1,566,156 bytes), `robot-rigged 3.glb` (13,573,544 bytes), `stone-golem-rigged 2.glb` (14,705,580 bytes), and `werewolf-rigged 4.glb` (14,284,052 bytes). The idle render-loop fix reduces ongoing GPU work, but it does not compress the files. No binary asset was altered because a compatible GLB optimization and visual/animation comparison pipeline was not available in this review.
- **Device validation remains outstanding:** iPhone Safari/PWA, iPad, desktop browsers, VoiceOver, push delivery, and signed-in multi-device household isolation still require real device/browser and test-account coverage.

No production database, migration, RLS policy, grant, account, secret, or deployed Edge Function was changed during these follow-up checks. Household pay visibility remains shared as previously requested.
