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

  const body = await req.json().catch(() => null);
  const targetId = typeof body?.user_id === "string" ? body.user_id : "";
  const confirmation = typeof body?.confirm_email === "string" ? body.confirm_email.trim().toLowerCase() : "";
  if (!targetId || targetId === userData.user.id) return reply(400, { error: "You cannot delete your own account from this screen." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: target, error: targetError } = await admin.auth.admin.getUserById(targetId);
  if (targetError || !target.user?.email) return reply(404, { error: "Account not found." });
  if (target.user.email.trim().toLowerCase() !== confirmation) return reply(400, { error: "The email confirmation does not match." });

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
  const { error: auditError } = await admin.from("app_activity_log").insert({
    actor_user_id: userData.user.id,
    target_user_id: targetId,
    entity: "auth.users",
    action: "account_deleted",
    record_id: targetId
  });
  if (auditError) {
    // The account is already deleted; say so plainly instead of hiding the
    // missing audit record behind a clean success.
    console.error("Account deleted but audit log insert failed:", auditError.message);
    return reply(200, { deleted: true, auditRecorded: false, warning: "Account deleted, but the audit log entry could not be written. Please note this deletion manually." });
  }
  return reply(200, { deleted: true, auditRecorded: true });
});
