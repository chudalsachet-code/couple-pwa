# Supabase production reconciliation — 26 December 2026

## Production actions completed

Project: `couple-roster` (`kgyhwtagbhaoagxyzklg`).

The following approved production actions were completed:

1. **Secure household invites migration history repaired.** The live invite schema and related functions, indexes, RLS, grants, and signup trigger had already been compared with the migration source. The migration ledger row `20261223090000 / secure_household_invites` was inserted as a metadata-only repair. No invite DDL was replayed and no invite data was changed. A rollback of this bookkeeping repair is only:
   ```sql
   delete from supabase_migrations.schema_migrations
   where version = '20261223090000'
     and name = 'secure_household_invites';
   ```
   Do not run the migration's destructive down SQL as a way to reverse this history repair.

2. **Push retry backoff migration applied.** Supabase recorded version `20261226044407`, name `push_retry_backoff`. It adds nullable `next_attempt_at` columns to `reminder_push_deliveries` and `household_chat_push_deliveries`, adds partial retry indexes, and updates both claim functions to honor retry due-times. Verification confirmed both columns, both indexes, and both claim functions exist. Existing rows receive NULL and remain immediately eligible.

3. **Reminder push Edge Function deployed.** `send-reminder-push` is ACTIVE at version 8, with JWT verification **enabled**. The deployed code uses pinned `@portable/web-push@0.2.0` and `@supabase/supabase-js@2.95.0`, and includes the retry helper. The existing cron request continues to authenticate with JWT plus its existing `x-push-cron-secret` check.

No other Edge Functions, Auth settings, secrets, or unrelated production data were changed.

## Retry behaviour

Failed sends are scheduled after 30s, 60s, 120s, and 240s following attempts 1–4. Attempt 5 is terminal. Success and cancellation clear the retry timestamp. Stale processing locks continue to be reclaimed after their existing five-minute lease.

## Rollback

The matching down migration first restores the previous claim function definitions, then drops the two retry indexes and the two new columns. It does not delete delivery rows. Before rollback, inspect pending retries and pause or drain the worker to avoid concurrent claims; restore the previous Edge Function source in the same maintenance window.

The invite migration-history repair is independent and should be rolled back only by deleting the one ledger row shown above. Do not drop the live invite table or its supporting objects.

## Verification and remaining limits

- The live migration ledger now includes both `20261223090000_secure_household_invites` and `20261226044407_push_retry_backoff`.
- The new push columns, indexes, and claim functions were verified with a read-only SQL check.
- The function deployment response confirmed version 8 and `verify_jwt: true`.
- The pre-deployment cron logs show successful HTTP 200 calls to version 7. A post-deployment cron invocation should be checked separately to confirm version 8 is serving; no real household notification was sent as a test.
- The full schema baseline is still incomplete because a complete schema dump and literal `supabase migration list --linked` CLI output were not available. The migration history and selected live objects were reconciled, but this is not a certification of every object in the database.
- The unrelated proposed migration `20261226050000_harden_ai_rate_limits` remains intentionally unapplied: its SQL body and intended delta were never supplied, and the existing AI quota functions/rate limits are already live.
- `weekly-briefing`, `owner-delete-user`, `dynamic-processor`, and `delete-account` were not changed by this production release.
