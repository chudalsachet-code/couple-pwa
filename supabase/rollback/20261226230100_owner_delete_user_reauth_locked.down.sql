-- Rollback for 20261226230100_owner_delete_user_reauth_locked.sql
-- Drops the locked owner-delete RPC. The Edge Function then falls back to
-- its previous path (password re-auth via sign-in, unlocked last-owner
-- checks, Auth Admin API delete), so owner deletion keeps working with the
-- weaker race protection. private.delete_account_attempts is left in place
-- because the self-delete rate limit shares it.

drop function if exists public.owner_delete_user(uuid, text, text);
