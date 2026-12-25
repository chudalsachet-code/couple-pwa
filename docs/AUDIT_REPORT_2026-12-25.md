# Full Repository Audit Report — 25 December 2026

## Scope and method

- Repository: `chudalsachet-code/couple-pwa`
- Audited base: `main` at `e41e9c4db8991c416f05814a814ea8dd17bfb2ae`
- Static inventory: 185 tracked paths, including 31 Supabase migrations, 29 rollback scripts, 23 Node test files, 3 GitHub Actions workflows, all listed application modules, and all eight requested primary stylesheets.
- Review method: source inspection, Git tree/path comparison, CSS brace-balance checks, script/manifest asset-reference checks, and inspection of existing test/workflow coverage. This is not a substitute for authenticated runtime or device testing.
- File inventory inspected: `index.html`, `manifest.json`, `sw.js`; all six requested core JS modules; all 13 requested feature JS modules; all seven requested auth/ownership/AI/push modules; all five Edge Function directories; all 31 migration files and 29 rollback files; all nine `supabase/setup` scripts plus their README; and all eight requested primary stylesheets.

## Blocker / Security

### Confirmed blockers
- None confirmed by the static review.

### Security controls reviewed
- The browser client uses the publishable/anon Supabase key. A repository search found service-role secret references in server-side Edge Functions and documentation/tests, not in the browser application. The owner account deletion function obtains the caller identity and checks the app-wide approver RPC before using the service-role client.
- Household administration is a separate boundary: the household member-management RPCs check the caller's household `admin` membership; app-wide account approval/deletion uses `account_approvers`. No privilege crossover was identified in the reviewed paths.
- The AI proxy authenticates the bearer token with Supabase `auth.getUser()`, validates the request body/model, and returns explicit 429 responses with `Retry-After`. The off-day planner quota is a separate per-user/per-intent limit.
- The reviewed finance and quota migrations enable RLS and revoke broad client grants before granting only the required authenticated operations. The suspension migration adds restrictive active-account policies and write guards.
- No changes were made to live Supabase, secrets, RLS, grants, auth settings, or account records.

### Security verification still required
- A signed-in integration test is still needed to prove owner deletion, suspension enforcement with an already-issued JWT, household-admin separation, and the six-per-hour AI quota against a live test project. Those checks were deliberately not run against production.

## Data / Logic Bug

### Fixed on this branch
1. **Off-day planner used the `weekend` type for every date with no roster entries.** A weekday with no shifts was therefore labelled as a weekend, and the AI prompt described the wrong kind of free time. The Edge Function's strict input validator also did not accept a neutral full-day-off type. The client now emits `dayoff`, the server validator accepts it, and a regression test covers the weekday case.
2. **Offline queue flush coordination was global rather than owner-scoped.** If one account/household flush was in progress, a concurrent flush for a different owner returned the first owner's promise and did not process the second owner's writes in that pass. Flush locks are now keyed by owner. Idempotency keys, ordering, replacement handling, and retry/drop semantics are unchanged; a cross-owner concurrency regression test was added.

### Reviewed without a confirmed defect
- Expense one-time versus recurring save paths, recurring payment idempotency, rent conversion compensation/correlation IDs, loan repayment visibility, and offline expense overlays have dedicated tests in the existing suite.
- Date-only recurrence helpers use UTC calendar arithmetic; roster/home/pay presentation uses local calendar dates in the inspected paths. DST and overnight behavior have existing unit coverage.
- No new database migration was justified by the fixes in this branch.

## UI / CSS / Layout Issue

### Fixed on this branch
1. **Broken optional manifest screenshots.** `manifest.json` referenced `screenshots/desktop.png` and `screenshots/mobile.png`, neither of which exists in the repository. The optional screenshot entries were removed instead of inventing or adding placeholder images.
2. **Offline app-shell icon gap.** The manifest declares `icons/icon-maskable-512.png`, but the service-worker precache omitted it. The maskable icon is now included in the app shell.
3. **Service-worker cache-write rejection.** A successful network response previously started `cache.put()` without awaiting or catching it. A quota/storage failure could create an unhandled rejection. The cache update is now attached to the fetch event lifetime and failures are handled without replacing the network response. A regression test covers a rejected cache write.

### Static layout checks
- All eight requested stylesheets have balanced opening/closing CSS rule braces.
- The inspected global/iOS/theme styles include safe-area handling and reduced-motion rules; the main UI, roster, and AI styles also contain reduced-motion support. No broad CSS redesign was made.
- `index.html` script and stylesheet paths resolve to tracked repository files. Manifest icon paths resolve after removal of the two missing screenshot references.
- The service worker intentionally avoids intercepting cross-origin requests; its same-origin cache strategy and scope-relative notification routing were retained.

### Views and overlays reviewed
- Home: next-week list, inline weather placement, shared Off Days & Plans card.
- Roster/calendar: month/year drill-down, long-press/day detail and time-picker overlay code paths.
- Expenses/loans: one-time versus recurring controls, collapsed Loans Given section, form icon exclusion, conversion and repayment flows.
- Shopping/reminders: submit handlers, offline queue integration, date/time construction and empty/error rendering.
- AI widget: mode controls, message rendering paths, quota note, planner actions.
- More/account: import/export controls, account/profile flows, invite and logout controls.
- Static review cannot establish actual light/dark contrast ratios, focus order, notch clipping, scroll locking, or tap behavior on a real iPhone viewport.

## Minor / Cleanup

1. **Migration/rollback inventory drift remains.** There are 31 migration files and 29 matching `.down.sql` files. The missing rollback counterparts are:
   - `20261223090000_secure_household_invites.sql`
   - `20261225073320_enforce_suspended_account_access.sql`

   These were not given speculative rollback scripts: reverting the invite migration must restore the prior auth signup trigger behavior, while reverting the suspension migration would remove restrictive account-access guards and could conflict with later migrations. The existing 29 rollback scripts were left untouched. This is an explicit follow-up item requiring a reviewed, dependency-aware rollback design.

2. The Node test workflow is defined twice (`javascript-tests.yml` and `node-tests.yml`). This is redundant CI work, not a correctness defect, so neither workflow was removed.
3. No existing rollback file was deleted or edited.

## Test and runtime status

- Existing suite: 23 Node test files, run by the repository workflows with Node.js 22 using `node --test tests/*.test.js`.
- JavaScript syntax workflow: `node --check` over `js/**/*.js` plus `sw.js`.
- Deno workflow: Deno v2 type-checks the Gemini proxy, reminder push, delete-account, and weekly-briefing Edge Functions.
- New regression coverage added for the weekday full-day-off classification, concurrent flushes for different owners, manifest icon paths, service-worker cache-write failure, and hardened historical push setup scripts.
- Local test execution was unavailable because this environment could not clone the GitHub repository. CI on final PR head `634b2a1cdd5a83200becf97841a3d91b25172a4e` passed: 133 Node tests, 0 failures; JavaScript syntax checks passed; Deno v2 Edge Function type-check passed. Both duplicate Node workflows also passed.
- Not executed here: browser smoke tests, authenticated household end-to-end tests, Android install/update, iOS Home Screen PWA tests, VoiceOver/touch-target testing, live Supabase checks, or a GitHub Pages deployment smoke test.
