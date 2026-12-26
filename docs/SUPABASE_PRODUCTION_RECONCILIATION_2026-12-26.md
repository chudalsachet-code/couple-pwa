# Supabase production reconciliation — 26 December 2026

## Scope and safety

This review compared the repository migration directory and source files with the live migration ledger and selected live PostgreSQL definitions in project `couple-roster` (`kgyhwtagbhaoagxyzklg`). No production SQL, migration repair, Auth change, secret change, or Edge Function deployment was performed.

The remote migration ledger contains 35 entries. Repository history has filename/timestamp drift: several missing local filenames have equivalent named remote entries under later timestamps, while some remote-only entries have no corresponding source file on current `main`. A missing timestamp is not proof that the DDL is absent. Do not run bulk `supabase db push`, replay old migrations, or use `migration repair` until all source and live object differences have been reconciled.

## Findings verified against live PostgreSQL

- AI quota foundation exists: `private.ai_proxy_rate_limits`, `private.ai_proxy_intent_rate_limits`, and private consume functions for both quota types. The public Gemini proxy currently calls the caller-bound `consume_ai_proxy_rate_limit` wrapper. The proposed separate migration `20261226050000_harden_ai_rate_limits` was not present in the repository, and no approved SQL body was supplied. Do not invent or apply it. Review the live function ACLs and exact hardening requirement before authoring it.
- Suspended-account write guard exists: `private.reject_suspended_account_write()` and `private.account_is_active()`, with triggers on application tables and RLS guard policies on newer tables. Its remote migration is recorded as `20261225115814`. Do not replay it.
- Household invitation table, policies, indexes, and signup-related functionality exist live. The missing old filename is a history/source issue, not grounds to recreate the objects.
- Household transfer authorization includes a post-lock authorization recheck in the live function.
- Finance indexes `household_expense_categories_created_by_idx` and `recurring_expenses_owner_id_idx` exist live.
- `recurring_expenses.amount_type` exists with the fixed/variable constraint.
- Push delivery tables do not have a `next_attempt_at` column. The current claim functions retry failed deliveries without a scheduled delay. Exponential retry backoff is therefore missing.

## Push retry implementation in this PR

Adds `next_attempt_at timestamptz` to reminder and household-chat delivery rows, partial indexes for pending/failed records, and replaces both claim functions so failed rows are eligible only when their scheduled retry time has arrived. Existing pending/failed rows get NULL and remain immediately eligible, avoiding a deployment-time lockout.

Both push delivery paths schedule bounded delays after failed sends: 30s, 60s, 120s, and 240s after attempts 1–4. Attempt 5 is terminal. Success and cancellation clear the retry timestamp. Stale processing locks continue to be reclaimed after their existing five-minute lease.

The push sender imports are pinned to the same versions currently deployed: `@portable/web-push@0.2.0` and `@supabase/supabase-js@2.95.0`.

## Rollback

The matching down migration first restores the previous claim function definitions, then drops the two retry indexes and the two new columns. It does not delete delivery rows. Before production rollback, inspect pending retries and pause or drain the worker to avoid concurrent claims while reverting. Restore the prior Edge Function source in the same maintenance window.

## Deployment order (not executed)

1. Reconcile the full production schema and migration source history; obtain a schema dump if available. A missing Docker/Podman installation is not a reason to reset or replay migrations.
2. Test this migration and rollback on a disposable Supabase project or restored backup.
3. Apply this migration once, then deploy the matching `send-reminder-push` function with JWT verification enabled (the existing cron secret remains an additional application-level check).
4. Verify both reminder and household-chat delivery paths with test subscriptions and controlled failures. Do not send test notifications to real household members without consent.
5. Keep `weekly-briefing`, `owner-delete-user`, and the existing deployed `dynamic-processor` unchanged until their deployed source/config is independently compared with the intended release artifacts.

## Remaining evidence needed

- A complete `pg_dump --schema-only` (or equivalent full schema export) and exact CLI `supabase migration list --linked` output are still needed to certify every table, constraint, grant, policy, trigger, index, and function.
- Recover the missing source for production-only migration versions, including `20261225073320`, `20261225111136`, `20261225115814`, `20261225223504`, `20261225224551`, `20261225224555`, and `20261226033531`, from backups, SQL editor history, or migration history statements where available.
- Do not create `20261226050000_harden_ai_rate_limits` until the requested hardening behaviour is specified and tested against the existing quota functions and ACLs.


## Recovered migration-history source (read-only)

The 16 remote-only migration source statements were recovered verbatim from `supabase_migrations.schema_migrations.statements` into `supabase/recovered-migrations/`. These are provenance archives only; Supabase CLI does not treat this directory as the active migration directory. Each file is explicitly marked not to replay against production.

The eight current repository migration files absent by exact version in the remote ledger reconcile as follows:

| Current repository file | Matching remote ledger version | Source comparison |
|---|---|---|
| `20261223090000_secure_household_invites` | No matching ledger row | Live invite table, policies, indexes and signup-related objects exist; original application path is not proven by migration history. Keep as unresolved provenance. |
| `20261224090000_reserve_all_member_name` | `20261225114838` | Exact SQL after whitespace normalization. |
| `20261225060000_expense_settle_up_recurring` | `20261225091602` | Exact SQL after whitespace normalization. |
| `20261225070000_weekly_briefing` | `20261225114847` | DDL and cron SQL are identical; only explanatory comments differ. |
| `20261225120000_household_owner_member_management` | `20261225114915` | Exact SQL after whitespace normalization. |
| `20261225140000_recurring_dues_target` | `20261225091606` | Exact SQL after whitespace normalization. |
| `20261225160000_expense_categories_and_daily_cadence` | `20261225091610` | Exact SQL after whitespace normalization. |
| `20261225180000_owner_activity_and_deletion_controls` | `20261225115004` | Exact SQL after whitespace normalization. |

The nine other remote-only versions are archived without renaming or inserting duplicate files into the active migration directory: `20261225073320`, `20261225091725`, `20261225092015`, `20261225111136`, `20261225115814`, `20261225223504`, `20261225224551`, `20261225224555`, and `20261226033531`.

This establishes the original SQL for all 16 remote-only ledger rows. It does not by itself certify all later manual Dashboard DDL, grants, policies, or data-dependent behaviour. The secure-household-invites file remains the one local-only migration without a corresponding remote ledger row; do not mark it applied based solely on table existence.

## AI rate-limit reconciliation

The live ledger records `20261223050128_durable_ai_proxy_rate_limit` and `20261225111136_off_day_planner_rate_limit`. Both private quota tables and both private caller-bound quota functions exist. Their corresponding public RPC wrappers are `SECURITY INVOKER`. The main Gemini proxy calls the shared 15-per-60-second quota. Thus the base AI rate-limiting feature and intent-specific rate limiting are live; the proposed `20261226050000_harden_ai_rate_limits` has no repository SQL or remote ledger row, and no additional requirement was supplied to define its intended delta. It is deliberately not fabricated or applied.


## Edge Function source parity

- Live `dynamic-processor` is ACTIVE at version 11 with JWT verification enabled. Its deployed `index.ts` contains the off-day planner flow and its six-per-hour intent quota. The current repository `supabase/functions/gemini-proxy/index.ts` was missing that entire branch. This PR restores the deployed index source verbatim to the repository's canonical `gemini-proxy` source path. The deployed function name remains `dynamic-processor`; no new `gemini-proxy` function is created. Its companion `validate.mjs` already matched the repository exactly.
- Live `weekly-briefing` is ACTIVE at version 2 with JWT verification disabled. Its source matches the repository except that the deployed package imports are pinned to Web Push `0.2.0` and Supabase JS `2.95.0`. This PR aligns the repository imports to those deployed versions. Keep JWT verification disabled when deploying this cron-only function.
- Live `owner-delete-user` is ACTIVE at version 1 with JWT verification enabled, and its deployed `index.ts` matches the repository exactly.
- Live `send-reminder-push` is ACTIVE at version 7 with JWT verification enabled and pinned dependencies. This PR adds retry behaviour and preserves those pinned versions; deploy it only together with the matching database migration.

No Edge Function deployment was performed during reconciliation.


## Active migration directory alignment

The active `supabase/migrations` directory has now been aligned to the exact production versions for the seven migrations whose SQL was proven equivalent, and the nine remaining remote-only migration sources have been restored as active migration files. Their SQL was copied from the live ledger, not reconstructed. This leaves one local-only migration, `20261223090000_secure_household_invites`, which has no production ledger row. Its table, indexes, policies, and signup trigger exist live, but it must remain a deliberate reconciliation item until the full live function/table/ACL comparison is reviewed and the owner approves a one-version migration-history repair. Do not run `supabase db push` while that local-only migration remains.

The active migration set should now contain the 35 exact remote versions plus the single unrecorded invite migration. The 16 files under `supabase/recovered-migrations/` remain read-only provenance copies and are not part of the CLI migration scan.


## Secure household invites — final live-object comparison

The remaining local-only migration `20261223090000_secure_household_invites` has now been compared against live PostgreSQL:

- All nine table columns, nullability, defaults, primary/unique/foreign-key/check constraints match the migration source.
- Both migration-created indexes exist.
- RLS is enabled. The live authenticated policy is the later restrictive suspended-account guard; no client CRUD grant is present. Table privileges are restricted to service_role and postgres.
- `private.create_household_invite()` exists as SECURITY DEFINER with execute granted only to authenticated (plus owner); `public.create_household_invite()` is SECURITY INVOKER and has no anon grant.
- `private.create_account_signup_request()` matches the migration body; the `auth.users` after-insert trigger `on_auth_user_created_signup_request` points to it.
- Later activity-capture and suspended-account triggers on `household_invites` are additional live changes and are not part of the original migration.

This is strong evidence that the invite migration's DDL is already present. The remaining difference is migration-ledger bookkeeping only. Do not execute the migration SQL again. The safe reconciliation is a one-version metadata-only repair to mark `20261223090000` applied after owner approval; its rollback is to remove only that migration-ledger row (not to execute the destructive SQL down path or drop invite objects). This repair has not been performed.


## Final active-directory status after adding push retry

Correction to the earlier directory-count note above: after adding the new push-retry migration, the active `supabase/migrations` directory now contains 37 SQL files: all 35 versions already recorded remotely, the existing secure-household-invites migration `20261223090000` whose live DDL is present but whose ledger row is absent, and the new `20261226060000_push_retry_backoff` migration awaiting production release. The matching retry rollback is stored under `supabase/rollback/`, not in the active migration directory. There are no remaining remote-only migration versions. Do not run `supabase db push` until the invite metadata-only repair and the push-retry production release are separately approved and sequenced.
