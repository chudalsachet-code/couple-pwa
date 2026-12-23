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

`20261221223303_household_display_names` is present in Supabase migration history, and `household_members.display_name` exists in the live schema, but no original SQL or matching setup script exists in the repository or Git history. The chat push function now reads that column. Its original backfill/default behaviour cannot be inferred safely from the final column definition, so no synthetic historical migration has been created.

## Rollback safety

The expenses, chat-message, and chat-push rollback scripts delete persisted data. They now refuse to run unless the session setting `app.allow_destructive_rollback` is explicitly set to `true`. That setting is not enabled by any migration. A rollback still requires explicit owner approval and a verified restorable backup; the guard is not a substitute for approval.

## Operational rule

Do not run `supabase db push`, replay, or reset against production until the remaining `household_display_names` migration is recovered or a separately reviewed baseline strategy is approved. New migrations must use the live timestamp returned by Supabase and have a matching `.down.sql` file.
