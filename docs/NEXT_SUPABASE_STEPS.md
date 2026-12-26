# Next Supabase steps — what only you can do

Muse is not connected to your Supabase project, so these need you. Nothing here
is urgent-breaking; do them in order when you have 15 minutes. **Do not** run a
bulk `supabase db push`, replay, or reset — migration drift is documented in
`docs/MIGRATION_RECONCILIATION.md`.

## Already done (26 Dec 2026, per the reconciliation doc)
- Push-retry backoff migration `20261226044407` applied and verified.
- `send-reminder-push` v8 deployed, JWT verification **on**.
- Household-invite migration ledger repaired (metadata only).

## 1. Confirm send-reminder-push v8 is serving (2 min)
Dashboard → Edge Functions → `send-reminder-push` → Logs. Look for a cron
invocation **after** the v8 deploy returning HTTP 200 (pre-deploy logs only
proved v7). Then set a reminder 2 minutes ahead in the app and confirm the
push arrives. If logs show errors, copy the exact error to Muse.

## 2. Send Muse a schema baseline (unlocks full DB audit)
The repo still has no migration creating the core tables, so the database
cannot be rebuilt or fully audited from source:
```bash
supabase link --project-ref <your-project-ref>
supabase db dump --linked --schema public -f couple-pwa-baseline.sql
supabase migration list --linked
```
Send Muse `couple-pwa-baseline.sql` plus the migration-list output. Do not
apply the dump anywhere yourself.

## 3. Decide: AI rate-limit hardening (needs your go-ahead)
The existing AI quota functions are live, but they accept caller-supplied
limit/window parameters, so a signed-in user could call the RPC directly with
a tiny window and reset their own quota early. The fix is a small migration
that hard-codes the limits server-side (same function signatures, so the
deployed AI function keeps working) plus a rollback. It was intentionally
left unapplied because its SQL was never reviewed against live schema.
Say the word and Muse will write it for your review; you would apply it via
SQL Editor, verify AI chat still works, then record it with
`supabase migration repair --linked --status applied <version>`.

## 4. Edge Functions not changed in the last release
`weekly-briefing`, `owner-delete-user`, and `dynamic-processor` (the deployed
slug for `supabase/functions/gemini-proxy/`) were not redeployed. No action
needed unless Muse ships changes to them — if that happens you will get
exact deploy commands, including keeping **JWT off** for `weekly-briefing`
(its cron sends only `x-push-cron-secret`) and **JWT on** for the others.
Never create a new `gemini-proxy` function; update `dynamic-processor`.

## 5. Plan decisions only you can make
- **Leaked-password protection** is unavailable on the Free plan
  (Authentication → Policies on Pro). Either upgrade, or compensate with
  strong passwords + **MFA on your owner account** (Authentication →
  Multi-Factor).
- **Backups:** no point-in-time recovery on Free. Either upgrade, or export
  regularly (step 2's dump is schema-only; use Database → Backups / a data
  export too) and test one restore into a throwaway project.

## Tell Muse when done
Reply with which steps you did and any errors/advisor warnings, and Muse
will update the production-status docs so merged-vs-live stays truthful.
