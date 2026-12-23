# Migration history reconciliation — 23 December 2026

The Supabase migration history is authoritative for what has already been applied. The GitHub migration directory is the source of truth for future changes. This note records recovered source files without replaying historical migrations against production.

## Reconciled entries

| Live version | Name | Source action |
|---|---|---|
| `20261221124658` | `create_household_expenses` | Recovered from `supabase/setup/HOUSEHOLD_EXPENSES_PROPOSAL.sql`, whose header explicitly says it was applied as this migration. Live columns, constraints, indexes, RLS policies, and authenticated CRUD grant were checked against the script. Do not re-apply to production. |
| `20261221223303` | `household_display_names` | Recovered from the exact SQL retained in `supabase_migrations.schema_migrations.statements[1]`. The database row reports one statement and a NULL rollback field. The recovered forward file is the historical statement, not a newly invented replacement. |
| `20261222004509` | `household_chat_messages` | Renamed the existing GitHub migration/rollback files to the version recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because dropping the table deletes chat history. |
| `20261222010511` | `household_chat_push_notifications` | Renamed the existing GitHub migration/rollback files to the version recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because it drops delivery records and related functions. |
| `20261222010532` | `restrict_household_chat_push_enqueue_rpc` | Renamed the migration to the live version and added the missing rollback file. The rollback is intentionally a no-op: the preceding migration already revokes PUBLIC/anon execution and grants the enqueue function only to service_role; re-granting authenticated execution would reopen a SECURITY DEFINER entry point. |

## Display-name migration provenance and drift

The original forward SQL for `20261221223303` was read from the production migration-history row, not reconstructed from the final schema. It adds and backfills `household_members.display_name`, updates `provision_approved_household()`, changes the reminder/expense checks to length checks, and updates `claim_due_reminder_pushes()` to match display names while retaining the prior admin/member fallback.

The same column was subsequently changed by separate Dashboard SQL on 22 December 2026. The retained logs show:
- a role-based backfill and default of `'Member'`;
- a column comment describing the preferred name;
- temporary soft-length constraints and a lookup index;
- a later manual cleanup that removed the lookup index and soft-length constraints, restored the hard expense payer check, and attempted (but did not leave) a reminder person check.

The current live schema reflects that later cleanup: `display_name` remains nullable with default `'Member'` and its comment; the display-name index and soft-length constraints are absent; `household_expenses_paid_by_check` allows the original two names; and no `for_person` check remains on `reminders`. The later cleanup also touched unrelated objects (`shifts.notes`, `shifts.updated_at`, `shopping_items.created_by`, and `user_settings`); those changes are not part of this recovered migration and have not been recreated here.

The down file is guarded and only a semantic rollback. Supabase stored no rollback SQL for this migration. The prior `provision_approved_household()` body is restored from the repository's `ADMIN_ACCOUNT_APPROVAL.sql`; the prior `claim_due_reminder_pushes()` role matcher is reconstructed from the recovered migration's explicit reference to the old admin/member mapping. It is labelled as reconstructed, not byte-for-byte historical source. It also refuses to run while a later public function still references `household_members.display_name`.

## Rollback safety

The display-name down file drops `household_members.display_name` and its stored values. It refuses to run unless the session setting `app.allow_destructive_rollback` is explicitly set to `true`, and checks for dependent functions first. This setting is only a guard; it is not a substitute for explicit owner approval, a verified restorable backup, and a reviewed rollback plan. Do not run this down file against production as part of routine maintenance.

The expenses, chat-message, and chat-push rollback scripts also delete persisted data or functions and are guarded for the same reason.

## Operational rule

Do not run `supabase db push`, replay, or reset against production yet. The recovered historical migration now matches the version recorded by Supabase, but the later Dashboard/manual DDL drift and the incomplete original bootstrap history still need a separately reviewed forward baseline before a clean project can be safely rebuilt. New migrations must have matching rollback files and must be tested in a disposable environment before production application.
