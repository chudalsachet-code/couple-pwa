// App owner deletes a whole household AND every member's account + data.
// Self-contained single file for Supabase Dashboard paste-deploy.
// Slug: owner-delete-household, JWT ON. Service role stays server-side.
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Household tables without ON DELETE CASCADE from households (cleared first
// in the fallback path; the preferred RPC already handles these).
const HOUSEHOLD_TABLES = [
  "household_loan_repayments", "household_loans", "household_expenses",
  "recurring_expenses", "shift_history", "shifts", "shopping_items",
  "app_settings", "reminders", "household_chat_messages", "member_income",
  "household_expense_categories", "household_invites",
];

Deno.serve(async (req: Request) => {
  if ((req.headers.get("Origin") || "").replace(/\/$/, "") !== ORIGIN) return reply(403, { error: "Origin is not allowed." });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "POST required." });
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Please sign in again." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !anon || !serviceKey) return reply(503, { error: "Household deletion is not configured." });

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData.user?.email) return reply(401, { error: "Your session is no longer valid." });
  const { data: isOwner, error: ownerError } = await caller.rpc("is_account_approver");
  if (ownerError || isOwner !== true) return reply(403, { error: "App owner access required." });

  const rawBody = await req.text().catch(() => "");
  if (new TextEncoder().encode(rawBody).byteLength > 4096) return reply(413, { error: "Request is too large." });
  let body: Record<string, unknown> | null = null;
  try { const p = JSON.parse(rawBody); if (p && typeof p === "object" && !Array.isArray(p)) body = p; } catch { /* below */ }
  const householdId = typeof body?.household_id === "string" ? body.household_id : "";
  const confirmName = typeof body?.confirm_name === "string" ? body.confirm_name.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!UUID.test(householdId)) return reply(400, { error: "Invalid household." });
  if (!confirmName) return reply(400, { error: "Type the exact household name to confirm." });
  if (!password || password.length > 1024) return reply(400, { error: "Enter your password to confirm." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: household, error: hhError } = await admin.from("households").select("id,name").eq("id", householdId).maybeSingle();
  if (hhError) return reply(502, { error: "Could not verify that household. Please try again." });
  if (!household) return reply(404, { error: "Household not found." });
  if (String(household.name || "").trim() !== confirmName) return reply(400, { error: "The household name confirmation does not match." });

  const { data: members, error: memberError } = await admin.from("household_members").select("user_id").eq("household_id", householdId);
  if (memberError) return reply(502, { error: "Could not list household members. Nothing was deleted." });
  const memberIds = [...new Set((members || []).map((m: { user_id: string }) => m.user_id).filter(Boolean))];

  // Never delete an app owner (including yourself) through this screen:
  // that could lock everyone out of admin permanently.
  const { data: approvers, error: approverError } = await admin.from("account_approvers").select("user_id");
  if (approverError) return reply(502, { error: "Could not verify app-owner safeguards. Nothing was deleted." });
  const approverIds = new Set((approvers || []).map((a: { user_id: string }) => a.user_id));
  if (memberIds.some((id) => approverIds.has(id))) {
    return reply(409, { error: "This household contains an app owner, so it cannot be deleted here. Remove the app owner from the household first." });
  }

  // Re-authenticate the owner with their password (throwaway session).
  const reauth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: reauthError } = await reauth.auth.signInWithPassword({ email: userData.user.email, password });
  if (reauthError) return reply(400, { error: "That password is not correct." });
  await reauth.auth.signOut({ scope: "local" }).catch(() => {});

  // 1) Delete household + all its data. Preferred: existing locked RPC
  //    (re-checks owner + name, writes audit row). Fallback: service role.
  const { error: rpcError } = await caller.rpc("owner_delete_household", { p_household: householdId, p_confirm_name: confirmName });
  if (rpcError) {
    const rpcMissing = rpcError.code === "PGRST202" || rpcError.code === "42883" ||
      (/owner_delete_household/.test(rpcError.message || "") && /(does not exist|schema cache|could not find)/i.test(rpcError.message || ""));
    if (!rpcMissing) { console.error("owner_delete_household failed:", rpcError.message); return reply(500, { error: "The household could not be deleted. Nothing was deleted." }); }
    for (const table of HOUSEHOLD_TABLES) {
      const { error } = await admin.from(table).delete().eq("household_id", householdId);
      if (error && !/(does not exist|schema cache)/i.test(error.message || "")) {
        console.error(`household delete fallback ${table}:`, error.message);
        return reply(500, { error: "The household could not be fully deleted. Some data may remain; try again." });
      }
    }
    await admin.from("household_members").delete().eq("household_id", householdId);
    const { error: delError } = await admin.from("households").delete().eq("id", householdId);
    if (delError) return reply(500, { error: "The household could not be deleted." });
    await admin.from("app_activity_log").insert({
      actor_user_id: userData.user.id, household_id: householdId,
      entity: "households", action: "household_deleted", record_id: householdId,
    }).then(() => {}, () => {});
  }

  // 2) Delete every member's sign-in account (cascades their remaining
  //    per-user rows). Report any that fail instead of hiding them.
  const failed: string[] = [];
  for (const id of memberIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && (error as { status?: number }).status !== 404) { console.error("member delete failed:", id, error.message); failed.push(id); }
  }
  if (failed.length) {
    return reply(207, { deleted: true, household_deleted: true, users_deleted: memberIds.length - failed.length, users_failed: failed.length,
      error: `Household deleted, but ${failed.length} account(s) could not be deleted. Delete them from Admin → Accounts.` });
  }
  return reply(200, { deleted: true, household_deleted: true, users_deleted: memberIds.length });
});
