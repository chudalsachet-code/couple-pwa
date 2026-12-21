import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405, headers: corsHeaders });

  const authHeader = req.headers.get("Authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const geminiKey = Deno.env.get("GEMINI_API_KEY") || "";
  if (!supabaseUrl || !anonKey || !geminiKey) return Response.json({ error: "Gemini proxy server secrets are not configured." }, { status: 500, headers: corsHeaders });
  if (!authHeader.startsWith("Bearer ")) return Response.json({ error: "Authentication required." }, { status: 401, headers: corsHeaders });

  const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return Response.json({ error: "Invalid session." }, { status: 401, headers: corsHeaders });
  const { data: approval, error: approvalError } = await supabase.from("account_signup_requests").select("status").eq("user_id", userData.user.id).maybeSingle();
  if (approvalError) return Response.json({ error: "Could not verify account approval." }, { status: 403, headers: corsHeaders });
  if (approval?.status === "pending" || approval?.status === "rejected") return Response.json({ error: "This account has not been approved to use the app." }, { status: 403, headers: corsHeaders });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON body." }, { status: 400, headers: corsHeaders }); }
  const rawModel = String(body.model || "gemini-3.5-flash-lite").replace(/^models\//i, "");
  const model = rawModel === "gemini-2.5-flash" ? "gemini-3.5-flash-lite" : rawModel;
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model)) return Response.json({ error: "Invalid model name." }, { status: 400, headers: corsHeaders });

  const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
    body: JSON.stringify({ systemInstruction: body.systemInstruction, contents: body.contents, tools: body.tools, toolConfig: body.toolConfig, generationConfig: body.generationConfig }),
  });
  const result = await upstream.json().catch(() => ({}));
  return Response.json(result, { status: upstream.status, headers: { ...corsHeaders, "Cache-Control": "no-store" } });
});