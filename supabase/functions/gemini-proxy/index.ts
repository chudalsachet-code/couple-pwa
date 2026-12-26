import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { checkAttachments } from "./validate.mjs";

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_CONTENTS = 40;
const RATE_LIMIT = 15;
const RATE_WINDOW_SECONDS = 60;

function allowedOrigins(): string[] {
  // Exact GitHub Pages origin for the current production app; never accept wildcard origins.
  return ["https://chudalsachet-code.github.io"];
}

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Access-Control-Expose-Headers": "Retry-After",
    "Vary": "Origin",
  };
}

function jsonError(message: string, status: number, headers: Record<string, string>) {
  return Response.json({ error: message }, {
    status,
    headers: { ...headers, "Cache-Control": "no-store" },
  });
}


Deno.serve(async (req: Request) => {
  const origin = (req.headers.get("Origin") || "").replace(/\/$/, "");
  const origins = allowedOrigins();
  if (!origin || !origins.includes(origin)) {
    return jsonError("Origin is not allowed. Configure AI_ALLOWED_ORIGINS for this app.", 403, {});
  }
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return jsonError("POST required.", 405, headers);

  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonError("Authentication required.", 401, headers);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const geminiKey = Deno.env.get("GEMINI_API_KEY") || "";
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return jsonError("Gemini proxy server secrets are not configured.", 503, headers);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData?.user;
  if (userError || !user) return jsonError("Invalid session.", 401, headers);

  const { data: approval, error: approvalError } = await supabase
    .from("account_signup_requests").select("status")
    .eq("user_id", user.id).maybeSingle();
  if (approvalError) return jsonError("Could not verify account approval.", 403, headers);
  if (approval?.status === "pending" || approval?.status === "rejected") {
    return jsonError("This account has not been approved to use the app.", 403, headers);
  }

  // Shared, database-backed quota so requests through separate Edge Function isolates
  // consume the same per-account bucket. Fail closed if the quota cannot be checked.
  const { data: quotaData, error: quotaError } = await supabase.rpc(
    "consume_ai_proxy_rate_limit",
    { p_limit: RATE_LIMIT, p_window_seconds: RATE_WINDOW_SECONDS },
  );
  const quota = Array.isArray(quotaData) ? quotaData[0] : quotaData;
  if (quotaError || !quota || typeof quota.allowed !== "boolean") {
    console.error("AI request quota check failed:", quotaError?.message || "Missing quota response");
    return jsonError("AI service is temporarily unavailable. Please try again shortly.", 503, headers);
  }
  if (!quota.allowed) {
    const resetAt = Date.parse(String(quota.reset_at || ""));
    const retryAfter = Number.isFinite(resetAt)
      ? Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
      : RATE_WINDOW_SECONDS;
    return jsonError("AI request limit reached. Please wait a minute and try again.", 429, {
      ...headers, "Retry-After": String(retryAfter),
    });
  }

  const contentLength = Number(req.headers.get("Content-Length") || 0);
  if (contentLength > MAX_BODY_BYTES) return jsonError("Request is too large.", 413, headers);

  let rawBody: string;
  try { rawBody = await req.text(); } catch {
    return jsonError("Could not read request body.", 400, headers);
  }
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return jsonError("Request is too large.", 413, headers);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid object");
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body.", 400, headers);
  }

  const model = String(body.model || "gemini-3.5-flash-lite").trim();
  const permittedModels = (Deno.env.get("GEMINI_ALLOWED_MODELS") || "gemini-3.5-flash-lite")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model) || !permittedModels.includes(model)) {
    return jsonError("This Gemini model is not enabled for the app.", 400, headers);
  }
  if (!Array.isArray(body.contents) || body.contents.length < 1 || body.contents.length > MAX_CONTENTS) {
    return jsonError("Invalid conversation contents.", 400, headers);
  }
  const validContents = body.contents.every((entry) =>
    entry && typeof entry === "object" && !Array.isArray(entry) &&
    ["user", "model"].includes(String((entry as Record<string, unknown>).role)) &&
    Array.isArray((entry as Record<string, unknown>).parts) &&
    ((entry as Record<string, unknown>).parts as unknown[]).length <= 30
  );
  if (!validContents) return jsonError("Invalid conversation message format.", 400, headers);
  const attachment = checkAttachments(body.contents as { parts: Record<string, unknown>[] }[]);
  if (attachment) return jsonError(attachment.message, attachment.status, headers);

  // Reinforce immediate explicit writes without changing the authenticated browser-client tool boundary.
  const suppliedInstruction = body.systemInstruction && typeof body.systemInstruction === "object" && !Array.isArray(body.systemInstruction)
    ? body.systemInstruction as Record<string, unknown>
    : {};
  const suppliedParts = Array.isArray(suppliedInstruction.parts) ? suppliedInstruction.parts : [];
  const upstreamBody = {
    systemInstruction: {
      ...suppliedInstruction,
      parts: [
        ...suppliedParts,
        { text: "When the user explicitly requests a household change, call the matching tool and execute it immediately without asking for a second confirmation. Ask for clarification only if required details are missing or the target is ambiguous. Never claim success until the tool returns success. For roster shift adds/edits, preserve strict overlap validation: if a conflict is returned, do not overwrite, retry around it, or ignore it; explain the conflict and that nothing was changed. Keep all household ownership, authentication and database permission checks intact." },
      ],
    },
    contents: body.contents,
    tools: body.tools,
    toolConfig: body.toolConfig,
    generationConfig: body.generationConfig,
  };

  let upstream: Response;
  try {
    upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
        body: JSON.stringify(upstreamBody),
        signal: AbortSignal.timeout(45_000),
      },
    );
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return jsonError(timedOut ? "Gemini request timed out. Please try again." : "Gemini service is temporarily unavailable.", 502, headers);
  }

  const result = await upstream.json().catch(() => ({}));
  return Response.json(result, {
    status: upstream.status,
    headers: { ...headers, "Cache-Control": "no-store" },
  });
});
