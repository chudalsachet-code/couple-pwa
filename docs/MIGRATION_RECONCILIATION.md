# Migration history reconciliation — 23 December 2026

The Supabase migration history is authoritative for what has already been applied. The GitHub migration directory is the source of truth for future changes. This note records recovered source files without replaying historical migrations against production.

## Reconciled entries

| Live version | Name | Source action |
|---|---|---|
| `20261221124658` | `create_household_expenses` | Recovered from `supabase/setup/HOUSEHOLD_EXPENSES_PROPOSAL.sql`, whose header explicitly says it was applied as this migration. Live columns, constraints, indexes, RLS policies, and authenticated CRUD grants were checked against the script. Do not re-apply to production. |
| `20261221223303` | `household_display_names` | Recovered from the exact SQL retained in `supabase_migrations.schema_migrations.statements[1]` in production. The database row records one statement and a NULL rollback field. The recovered forward file preserves that statement body. |
| `20261222004509` | `household_chat_messages` | Reconciled the GitHub migration/rollback filenames to the versions recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because dropping the table deletes chat history. |
| `20261222010511` | `household_chat_push_notifications` | Reconciled the GitHub migration/rollback filenames to the versions recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because it drops delivery records and related functions. |
| `20261222010532` | `restrict_household_chat_push_enqueue_rpc` | Reconciled the migration filename to the live version and added the missing rollback file. The rollback is intentionally a no-op: the preceding migration already revokes PUBLIC/anon execution and grants the enqueue function only to service_role; re-granting authenticated execution would reopen a SECURITY DEFINER entry point. |

## Display-name migration provenance and later schema drift

The original forward SQL for `20261221223303` was read from the production migration-history row, not reconstructed from the final schema. It:
- adds `household_members.display_name` and backfills it from the member's own historical shifts;
- updates `provision_approved_household()` to persist the signup display name;
- changes the reminder and expense person checks to length checks;
- updates `claim_due_reminder_pushes()` to match display names case-insensitively while retaining the old admin/member fallback;
- revokes direct execution of the push-claim function from public/anon/authenticated and grants it to service_role.

The migration-history row has no stored rollback SQL. The later SQL activity is separate from this recovered historical migration. Dashboard logs from 22 December 2026 show follow-up scripts that:
- backfilled blank display names from the role mapping (admin → Sachet, otherwise Sandhya);
- set the display-name default to `'Member'`;
- added the preferred-name column comment;
- temporarily added soft-length checks and a display-name lookup index.

A later manual cleanup removed that index and the soft-length checks, restored the original two-name `household_expenses_paid_by_check`, attempted to restore a reminder-person check, and retained the display-name column and its values. That same cleanup also touched unrelated objects (`shifts.notes`, `shifts.updated_at`, `shopping_items.created_by`, and `user_settings`). Those unrelated operations are not part of the recovered migration and are not folded into its source file.

The current live schema was re-queried and matches the resulting state: `household_members.display_name` remains nullable with default `'Member'` and its comment; the display-name index and soft-length checks are absent; the hard expense payer check for the original two names exists; and no reminder `for_person` check remains. The later household chat push function also reads `display_name`, so that dependent function must be considered before any rollback of the column.

## Rollback safety

The display-name down file is a guarded semantic rollback, not byte-for-byte historical source, because Supabase stored no rollback SQL:
- The prior `provision_approved_household()` body is restored from the repository's older `supabase/setup/ADMIN_ACCOUNT_APPROVAL.sql`.
- The prior role-based reminder push matcher is reconstructed from the recovered migration's explicit reference to the old admin/member mapping.
- The down file checks for later public functions that still reference `household_members.display_name` and refuses to run while such dependencies exist.
- Dropping `household_members.display_name` deletes saved display-name values. The down file requires the session setting `app.allow_destructive_rollback=true`; this is only a guard, not a substitute for explicit owner approval, a verified restorable backup, and a reviewed rollback plan.

The expenses, chat-message, and chat-push rollback scripts also delete persisted data or functions and are guarded for the same reason. Do not run any of these down files against production as routine maintenance.

## Operational rule

Do not run `supabase db push`, replay, or reset against production yet. Recovering the historical SQL and aligning recorded migration filenames does not itself reconcile all subsequent Dashboard/manual DDL drift or the incomplete original bootstrap history. A separately reviewed, forward-only baseline strategy is still required before a clean project can be safely rebuilt. New migrations must have matching rollback files and must be tested in a disposable environment before production application.

No SQL was applied to Supabase as part of this PR.


## Household owner management — 25 December 2026

The feature branch adds migration `20261225120000_household_owner_member_management` and its matching rollback. It creates a household-scoped audit log and owner RPCs. These functions derive the acting user from `auth.uid()`, require `household_members.role='admin'` in the caller's household, lock the household and re-check authorization after the lock, and reject self-removal or removal of the last admin. The RPCs only delete a household membership row; they do not delete auth users or touch records in other households. The migration was syntax/transaction checked inside a rolled-back transaction and is not applied to production.

The rollback drops the new RPCs and audit table, including audit history written after deployment. Export audit history before using it if retention is required. Apply only after PR review and a disposable-environment test; do not replay the full migration history against production.
