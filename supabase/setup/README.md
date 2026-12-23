# Supabase setup scripts — bootstrap and historical notes

**Do not apply every file in this directory as a migration batch.**

The authoritative schema-change history is `../migrations/*.sql`, applied in timestamp order. Each new schema or RLS change must have a matching rollback in `../rollback/*.down.sql`.

Files in this directory are older bootstrap, one-off setup, proposal, or manual recovery notes. They may duplicate changes already represented in the live database. Before running any file here:

1. Check the live Supabase migration history.
2. Check the current schema and policies.
3. Confirm the script is not already represented by an applied migration.
4. Review whether it changes live data or permissions.
5. Prefer a new timestamped migration plus a matching rollback for any ongoing change.

The historical migration-source mismatch is documented in `../../docs/AUDIT_2026-12.md`. Do not use these setup files to fill missing migration history until the original SQL and rollback behaviour have been reconstructed and reviewed.
