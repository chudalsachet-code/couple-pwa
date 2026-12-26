// App owner deletes another person's account.
//
// Preferred path: public.owner_delete_user (migration
// 20261226230100_owner_delete_user_reauth_locked) re-checks owner access,
// verifies the owner's own password (rate-limited), locks the approver and
// household rows, re-checks the last-app-owner / sole-household-owner
// safeguards, writes the audit row and deletes the account, all in one
// database transaction.
//
// Fallback path (only when that RPC does not exist yet, i.e. the migration
// has not been applied): re-authenticate by signing in with the owner's
// password, run the previous unlocked safeguard reads, then delete through
// the Auth Admin API. Any other RPC error fails closed instead of falling
// back, so a broken migration cannot silently weaken the safeguards.
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const ORIGIN = "https://chudalsachet-code.github.io";
const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

const STATUS_REPLIES: Record<string, [number, string]> = {
  bad_password: [400, "That password is not correct."],
  rate_limited: [429, "Too many password attempts. Wait 15 minutes, then try again."],
  not_owner: [403, "App owner access required."],
  not_signed_in: [401, "Please sign in again."],
  self_delete: [400, "You cannot delete your own account from this screen."],
  not_found: [404, "Account not found."],
  email_mismatch: [400, "The email confirmation does not match."],
  last_app_owner: [409, "The last app owner cannot be deleted. Add another app owner first."],
  sole_household_owner: [409, "This user is the only owner of a household. Transfer that household's ownership before deleting the account."],
};

Deno.serve(async (req: Request) => {
  if ((req.headers.get("Origin") || "").replace(/\/$/, "") !== ORIGIN) return reply(403, { error: "Origin is not allowed." });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "POST required." });
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Please sign in again." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !anon || !serviceKey) return reply(503, { error: "Secure account deletion is not configured." });

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData.user) return reply(401, { error: "Your session is no longer valid." });
  const { data: isOwner, error: ownerError } = await caller.rpc("is_account_approver");
  if (ownerError || isOwner !== true) return reply(403, { error: "App owner access required." });

  const rawBody = await req.text().catch(() => "");
  if (new TextEncoder().encode(rawBody).byteLength > 4096) return reply(413, { error: "Request is too large." });
  let body: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(rawBody);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
  } catch { /* handled below */ }
  const targetId = typeof body?.user_id === "string" ? body.user_id : "";
  const confirmation = typeof body?.confirm_email === "string" ? body.confirm_email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
    return reply(400, { error: "Invalid account." });
  }
  if (targetId === userData.user.id) return reply(400, { error: "You cannot delete your own account from this screen." });
  if (!confirmation) return reply(400, { error: "The email confirmation does not match." });
  if (!password || password.length > 1024) return reply(400, { error: "Enter your password to confirm." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
  if (targetError) {
    // Only a real "not found" is a 404; a transient Auth failure must not
    // look like the account is already gone.
    if ((targetError as { status?: number }).status === 404) return reply(404, { error: "Account not found." });
    console.error("owner-delete-user lookup failed:", targetError.message);
    return reply(502, { error: "Could not verify that account. Please try again." });
  }
  if (!target.user?.email) return reply(404, { error: "Account not found." });
  if (target.user.email.trim().toLowerCase() !== confirmation) return reply(400, { error: "The email confirmation does not match." });

  // Preferred path: locked, atomic RPC (also re-verifies the password and
  // the email confirmation inside the transaction).
  const { data: status, error: rpcError } = await caller.rpc("owner_delete_user", {
    p_target: targetId,
    p_confirm_email: confirmation,
    p_password: password,
  });
  if (!rpcError) {
    if (status === "deleted") return reply(200, { deleted: true });
    const mapped = typeof status === "string" ? STATUS_REPLIES[status] : undefined;
    if (mapped) return reply(mapped[0], { error: mapped[1] });
    console.error("owner_delete_user returned an unexpected status:", status);
    return reply(500, { error: "The account could not be deleted. No account deletion was completed." });
  }
  const rpcMissing = rpcError.code === "PGRST202" || rpcError.code === "42883" ||
    (/owner_delete_user/.test(rpcError.message || "") &&
      /(does not exist|schema cache|could not find)/i.test(rpcError.message || ""));
  if (!rpcMissing) {
    console.error("owner_delete_user failed:", rpcError.message);
    return reply(500, { error: "The account could not be deleted. No account deletion was completed." });
  }

  // Fallback until the migration is applied: re-authenticate with the
  // owner's password (Auth applies its own sign-in rate limits), then the
  // previous safeguard reads and Admin API delete.
  if (!userData.user.email) return reply(401, { error: "Please sign in again." });
  const reauth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: reauthError } = await reauth.auth.signInWithPassword({
    email: userData.user.email,
    password,
  });
  if (reauthError) return reply(400, { error: "That password is not correct." });
  // End only the throwaway re-auth session, never the owner's real sessions.
  await reauth.auth.signOut({ scope: "local" }).catch(() => {});

  const { data: approvers, error: approverError } = await admin.from("account_approvers").select("user_id");
  if (approverError) return reply(500, { error: "Could not verify app-owner safeguards." });
  if ((approvers || []).some((a: {user_id:string}) => a.user_id === targetId) && (approvers || []).length <= 1) {
    return reply(409, { error: "The last app owner cannot be deleted. Add another app owner first." });
  }

  const { data: memberships, error: memberError } = await admin.from("household_members").select("household_id,role").eq("user_id", targetId).eq("role", "admin");
  if (memberError) return reply(500, { error: "Could not verify household ownership safeguards." });
  for (const membership of memberships || []) {
    const { count, error } = await admin.from("household_members").select("user_id", { count: "exact", head: true }).eq("household_id", membership.household_id).eq("role", "admin");
    if (error || (count || 0) <= 1) return reply(409, { error: "This user is the only owner of a household. Transfer that household's ownership before deleting the account." });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
  if (deleteError) return reply(500, { error: "The account could not be deleted. No account deletion was completed." });
  const { error: logError } = await admin.from("app_activity_log").insert({
    actor_user_id: userData.user.id,
    target_user_id: targetId,
    entity: "auth.users",
    action: "account_deleted",
    record_id: targetId
  });
  // The account is already deleted and cannot be rolled back; surface a
  // failed audit write in the logs instead of silently losing the record.
  if (logError) console.error("owner-delete-user audit log failed:", logError.message);
  return reply(200, { deleted: true });
});
