// Deletes the signed-in person's own account. It runs with the caller's token (no service_role key):
// public.delete_my_account checks the password (rate-limited in the database),
// removes only that person's data and their login,
// and leaves other household members untouched.
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const ORIGIN = "https://chudalsachet-code.github.io";
const MAX_BODY_BYTES = 4096;
const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

// Only the RPC's own user-facing messages are passed through; raw database
// errors (schema/constraint detail) stay in the function logs.
const KNOWN_ERRORS = [
  "That password is not correct",
  "Please sign in again",
  "The app owner account cannot be deleted while it is the only account that can approve new users",
];

Deno.serve(async (req: Request) => {
  if ((req.headers.get("Origin") || "").replace(/\/$/, "") !== ORIGIN) return reply(403, { error: "Origin is not allowed." });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "POST required." });

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply(401, { error: "Please sign in again." });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!url || !anonKey) return reply(503, { error: "Account deletion is not configured." });

  const rawBody = await req.text().catch(() => "");
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return reply(413, { error: "Request is too large." });
  }
  let body: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(rawBody);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
  } catch { /* handled below */ }
  if (body?.confirm !== "DELETE") return reply(400, { error: "Type DELETE to confirm." });
  if (typeof body.password !== "string" || !body.password || body.password.length > 1024) {
    return reply(400, { error: "Enter your password." });
  }

  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("delete_my_account", { p_password: body.password });
  if (error) {
    const known = KNOWN_ERRORS.find((message) => (error.message || "").includes(message));
    if (!known) console.error("delete_my_account failed:", error.message);
    return reply(known ? 400 : 500, { error: known || "Your account could not be deleted. Please try again." });
  }
  // The rate-limit migration makes the RPC return a status instead of
  // raising for a wrong password (raising would roll back the recorded
  // attempt). Before that migration it returns null on success and raises
  // on a wrong password, which the branch above already handled.
  if (data === "bad_password") return reply(400, { error: "That password is not correct." });
  if (data === "rate_limited") {
    return reply(429, { error: "Too many password attempts. Wait 15 minutes, then try again." });
  }
  if (data !== null && data !== "deleted") {
    console.error("delete_my_account returned an unexpected status:", data);
    return reply(500, { error: "Your account could not be deleted. Please try again." });
  }
  return reply(200, { deleted: true });
});
