# Production release ledger

Merged to `main` does **not** mean live. Supabase migrations and Edge Functions
are released separately, one at a time, and recorded here with the verification
result. Do not use a bulk `supabase db push`, replay, or reset while the
migration-history drift in `docs/MIGRATION_RECONCILIATION.md` remains.

Status below is taken from the audit documents and PR descriptions in this
repository. It has **not** been verified against the live Supabase project from
the code side; confirm in the Supabase dashboard before acting on it, and update
this file in the same change that releases each item.

## Pending (per `docs/AUDIT_REPORT_2026-12-26.md`)

| Item | What | Safe order |
|---|---|---|
| PR #93 | Household admin-transfer authorization migration (`20261226010000_harden_household_transfer_authorization.sql`) | 1st. Until applied, the concurrent-transfer stale-authorization race remains live. Then re-run Supabase advisors and verify the affected RPCs. |
| PR #94 | Finance foreign-key indexes (`20261226020000_index_finance_foreign_keys.sql`) | 2nd, after PR #93 is verified. |
| PR #91 | Pinned `send-reminder-push` and `weekly-briefing` Edge Functions | 3rd. Deploy from the pinned source, then test cron authentication and one controlled reminder/briefing delivery. |

| `20261226050000` | AI rate-limit hardening (server-side limit/window, intent allow-list) | After PR #93/#94. Same RPC signatures; no function deploy needed for this step. |
| `20261226060000` | Push retry backoff (`next_attempt_at` + claim functions) | Before deploying the updated `send-reminder-push`. |
| Edge Functions | Updated `send-reminder-push`, `weekly-briefing`, `dynamic-processor` (gemini-proxy source), `owner-delete-user` | After the two migrations above. JWT settings per `supabase/config.toml`. |

Step-by-step instructions for the person applying these:
`docs/SUPABASE_TODO.md`.

Also open as a decision, not a release: leaked-password protection is
unavailable on the current Supabase Free plan (see README "Known limits").

## Applied / merged since the audit

| Item | Status |
|---|---|
| PR #96 | Its description states both of its Supabase migrations were already applied to production. It also notes the change was not tested on a real device — a phone check of the update banner and home/calendar changes is still worth doing. |
| PR #97 | Merged to `main`. Production status of any database or Edge Function changes in it is not recorded here yet — confirm and fill in before relying on it. |

## How to record a release

Add a row with: item/PR, migration version or function name, date applied,
who applied it, verification performed (advisor result, RPC check, test
delivery), and the rollback reference. Move the item out of "Pending" in the
same commit.
