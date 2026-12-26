-- Rollback for 20261225092015_harden_finance_table_grants.sql
-- EXPLANATORY STUB — intentionally does nothing.
--
-- The migration revoked broad default privileges (including TRUNCATE,
-- REFERENCES and TRIGGER, which bypass RLS) on the finance tables and
-- granted back only the minimum authenticated privileges. The exact prior
-- grant set depended on Supabase default privileges at table-creation time
-- and is not recorded anywhere, so it cannot be restored faithfully.
-- Re-granting everything would silently re-open the hole this migration
-- closed. If a specific privilege is genuinely needed, grant that one
-- privilege explicitly in a new migration instead of rolling this back.
do $$ begin
  raise notice 'No-op: see comments in this file. Grant specific privileges in a new migration if needed.';
end $$;
