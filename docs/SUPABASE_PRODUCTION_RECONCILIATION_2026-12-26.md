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
