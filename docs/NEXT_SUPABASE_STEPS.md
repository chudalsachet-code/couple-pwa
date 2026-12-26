# Next Supabase steps — what only you can do

Muse is not connected to your Supabase project, so these need you. Nothing here
is urgent-breaking; do them in order when you have 15 minutes. **Do not** run a
bulk `supabase db push`, replay, or reset — migration drift is documented in
`docs/MIGRATION_RECONCILIATION.md`.

## Already done (26 Dec 2026, per the reconciliation doc)
- Push-retry backoff migration `20261226044407` applied and verified.
- `send-reminder-push` v8 deployed, JWT verification **on**.
- Household-invite migration ledger repaired (metadata only).
- AI rate-limit migration `20261226055000_harden_ai_rate_limits.sql` applied and verified (2026-12-26).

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

## 3. AI rate-limit fix — done ✅
Migration `20261226055000_harden_ai_rate_limits.sql` was applied and verified
on 2026-12-26. It hard-codes the AI limits (15/minute, 6 plans/hour) in the
database so a signed-in user can't reset their own quota. No further action
needed; `docs/APPLY_AI_RATE_LIMIT_FIX.md` is kept only as a record of how it
was applied. Do not re-run it.

## 4. Redeploy the hardened Edge Functions (Area 3 audit, 2026-12-26)
All five functions changed in source (auth/validation/push-reliability fixes;
no database migration needed). Deploy each one, keeping the JWT setting
exactly as shown — this is the step that makes the fixes live:

| Source folder | Deploy as (slug) | JWT verification |
|---|---|---|
| `supabase/functions/gemini-proxy/` | `dynamic-processor` (never create `gemini-proxy`) | **ON** |
| `supabase/functions/send-reminder-push/` | `send-reminder-push` | **ON** |
| `supabase/functions/weekly-briefing/` | `weekly-briefing` | **OFF** (cron sends only `x-push-cron-secret`) |
| `supabase/functions/delete-account/` | `delete-account` | **ON** |
| `supabase/functions/owner-delete-user/` | `owner-delete-user` | **ON** |

Dashboard way: Edge Functions → open the function → paste the new
`index.ts` (plus its helper files `validate.mjs` / `endpoint.mjs` /
`retry.mjs` / `briefing.mjs` / `holidays.mjs` where present) → Deploy, then
check the function's JWT toggle matches the table. CLI way:
`supabase functions deploy <slug>` and add `--no-verify-jwt` **only** for
`weekly-briefing` — except the AI proxy, whose folder name differs from its
slug, so deploy that one from the Dashboard (or ask Muse) to avoid creating
a stray `gemini-proxy` function. Afterwards smoke-test: ask the AI one question, set a
reminder 2 minutes ahead, and confirm both work. No secrets change.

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
