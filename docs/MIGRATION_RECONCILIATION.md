# Migration history reconciliation — 23 December 2026

The Supabase migration history is authoritative for what has already been applied. The GitHub migration directory is the source of truth for future changes. This note records recovered source files without replaying any historical migration.

## Reconciled entries

| Live version | Name | Source action |
|---|---|---|
| `20261221124658` | `create_household_expenses` | Recovered from `supabase/setup/HOUSEHOLD_EXPENSES_PROPOSAL.sql`, whose header explicitly says it was applied as this migration. Live columns, constraints, indexes, RLS policies, and authenticated CRUD grant were checked against the script. The recovered migration is not to be re-applied to production. |
| `20261222004509` | `household_chat_messages` | Renamed the existing GitHub migration/rollback files to the version recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because dropping the table deletes chat history. |
| `20261222010511` | `household_chat_push_notifications` | Renamed the existing GitHub migration/rollback files to the version recorded in Supabase. The migration body matches the archived setup script. The rollback is guarded because it drops delivery records and related functions. |
| `20261222010532` | `restrict_household_chat_push_enqueue_rpc` | Renamed the migration to the live version and added the missing rollback file. The rollback is intentionally a no-op: the preceding migration already revokes PUBLIC/anon execution and grants the enqueue function only to service_role; re-granting authenticated execution would reopen a SECURITY DEFINER entry point. |

## Still unresolved

`20261221223303_household_display_names` is present in Supabase migration history. The original SQL is absent from Git history, but Postgres logs contain a dashboard-applied script titled `20261222_display_names_and_flexible_person.sql`. It added `household_members.display_name`, backfilled blank values from the historical role mapping (admin → Sachet, otherwise Sandhya), set the default to `Member`, added soft length checks for expense payer/reminder person, created a display-name index, and added a column comment.

A later logged manual rollback removed the display-name index and the soft length checks, restored the old expense payer check, attempted to restore the reminder-person check, and deliberately retained the display-name column/data. The current live schema matches that partially rolled-back state: the display-name column/default/comment remain, the index and soft length checks are absent, the old expense payer check exists, and the reminder-person check is absent.

Because this was a sequence of dashboard SQL and a partial rollback—not a clean migration/down pair—and the migration-history version does not unambiguously identify which logged statement it records, no synthetic migration file has been created yet. The remaining work is to reconcile the full logged SQL sequence (including the unrelated columns/table rolled back in the same script) into a forward-only, idempotent migration that reproduces current production state on a fresh project. The chat push function's use of `display_name` is compatible with the retained column.

## Rollback safety

The expenses, chat-message, and chat-push rollback scripts delete persisted data. They now refuse to run unless the session setting `app.allow_destructive_rollback` is explicitly set to `true`. That setting is not enabled by any migration. A rollback still requires explicit owner approval and a verified restorable backup; the guard is not a substitute for approval.

## Operational rule

Do not run `supabase db push`, replay, or reset against production until the remaining `household_display_names` migration is recovered or a separately reviewed baseline strategy is approved. New migrations must use the live timestamp returned by Supabase and have a matching `.down.sql` file.
