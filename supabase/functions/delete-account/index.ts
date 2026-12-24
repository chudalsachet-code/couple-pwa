// Deletes the signed-in person's own account. It runs with the caller's token (no service_role key):
// public.delete_my_account checks the password, removes only that person's data and their login,
// and leaves other household members untouched.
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

  const body = await req.json().catch(() => null);
  if (body?.confirm !== "DELETE") return reply(400, { error: "Type DELETE to confirm." });
  if (typeof body.password !== "string" || !body.password) return reply(400, { error: "Enter your password." });

  const supabase = createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_ANON_KEY") || "", {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.rpc("delete_my_account", { p_password: body.password });
  if (error) return reply(400, { error: error.message || "Your account could not be deleted." });
  return reply(200, { deleted: true });
});
