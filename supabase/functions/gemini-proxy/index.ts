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
  if (approval && approval.status !== "approved") {
    return jsonError("This account has not been approved to use the app.", 403, headers);
  }
  if (!approval) {
    // Fail closed on a missing approval row, while keeping legacy/invited
    // accounts that predate signup requests: they must belong to a household.
    const { data: membership, error: membershipError } = await supabase
      .from("household_members").select("household_id")
      .eq("user_id", user.id).limit(1).maybeSingle();
    if (membershipError || !membership) {
      return jsonError("This account has not been approved to use the app.", 403, headers);
    }
  }
  // Suspended accounts keep a valid JWT until it expires; check explicitly.
  const { data: accessAllowed, error: accessError } = await supabase.rpc("account_access_allowed");
  if (accessError) {
    console.error("Account access check failed:", accessError.message);
    return jsonError("AI service is temporarily unavailable. Please try again shortly.", 503, headers);
  }
  if (accessAllowed !== true) {
    return jsonError("This account is suspended. Please contact the app owner.", 403, headers);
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
  if (body.mode === "off-day-planner") {
    const { data: intentData, error: intentError } = await supabase.rpc(
      "consume_ai_proxy_intent_rate_limit",
      { p_intent: "off-day-planner", p_limit: 6, p_window_seconds: 3600 },
    );
    const intentQuota = Array.isArray(intentData) ? intentData[0] : intentData;
    if (intentError || !intentQuota || typeof intentQuota.allowed !== "boolean") {
      console.error("Off-day planner quota check failed:", intentError?.message || "Missing quota response");
      return jsonError("Plan suggestions are temporarily unavailable. Please try again shortly.", 503, headers);
    }
    if (!intentQuota.allowed) {
      const resetAt = Date.parse(String(intentQuota.reset_at || ""));
      const retryAfter = Number.isFinite(resetAt) ? Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) : 3600;
      return jsonError("The off-day planner limit is six requests per hour. Please try again later.", 429, {
        ...headers, "Retry-After": String(retryAfter),
      });
    }

    const planner = body.planner && typeof body.planner === "object" && !Array.isArray(body.planner)
      ? body.planner as Record<string, unknown> : null;
    const allowedTypes = ["dayoff", "weekend", "evening", "morning"];
    if (!planner || !allowedTypes.includes(String(planner.windowType)) ||
      !Array.isArray(planner.dates) || planner.dates.length < 1 || planner.dates.length > 7 ||
      !Number.isInteger(planner.memberCount) || Number(planner.memberCount) < 1 || Number(planner.memberCount) > 20 ||
      !Array.isArray(planner.nearby) || planner.nearby.length > 8 ||
      !Array.isArray(planner.preferences) || planner.preferences.length > 8 ||
      !planner.weather || typeof planner.weather !== "object" || Array.isArray(planner.weather)) {
      return jsonError("Invalid off-day planner request.", 400, headers);
    }
    const dateRows = (planner.dates as unknown[]).filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry))
      .map((entry) => {
        const row = entry as Record<string, unknown>;
        return {
          date: String(row.date || ""),
          windowType: String(row.windowType || planner.windowType),
          windowLabel: String(row.windowLabel || ""),
        };
      });
    if (dateRows.length !== planner.dates.length || dateRows.some((row) =>
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !allowedTypes.includes(row.windowType) ||
      !row.windowLabel || row.windowLabel.length > 120
    )) return jsonError("Invalid off-day dates.", 400, headers);

    const nearby = (planner.nearby as unknown[]).map((entry) => {
      const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
      return { title: String(item.title || "").slice(0, 120), category: String(item.category || "place").slice(0, 50) };
    }).filter((item) => item.title);
    const weather = planner.weather as Record<string, unknown>;
    const weatherSummary = String(weather.summary || "").slice(0, 500);
    const suburbCandidate = String(weather.location || "").split(",")[0].trim().slice(0, 80);
    const suburb = /\d|\b(street|st|road|rd|avenue|ave|drive|dr|court|ct|crescent|cres)\b/i.test(suburbCandidate) ? "" : suburbCandidate;
    const preferences = (planner.preferences as unknown[]).map((value) => String(value).slice(0, 90))
      .filter((value) => !/\d/.test(value) &&
        !/\b(street|st|road|rd|avenue|ave|drive|dr|court|ct|crescent|cres)\b/i.test(value));
    const rainy = /rain|storm|wet/i.test(weatherSummary) ||
      Object.values((weather.byDate && typeof weather.byDate === "object" ? weather.byDate : {}) as Record<string, unknown>)
        .some((value) => value && typeof value === "object" && Number((value as Record<string, unknown>).rain || 0) >= 60);
    const promptData = {
      windowType: String(planner.windowType),
      dates: dateRows,
      memberCount: Number(planner.memberCount),
      weather: { summary: weatherSummary, location: suburb },
      nearby,
      preferences,
    };
    const plannerPrompt = [
      "Create up to three concise household plans for the shared off-time windows in this JSON.",
      "Return ONLY strict JSON in this exact shape: {\"cards\":[{\"windowLabel\":\"...\",\"title\":\"five to eight words\",\"description\":\"one or two sentences\",\"nearbyUsed\":false}]}",
      "Use the supplied window labels exactly. Titles must contain 5–8 words. Descriptions must be 1–2 useful, tailored sentences.",
      nearby.length
        ? "Nearby places are verified OpenStreetMap place names. You may mention only titles in the nearby array; never invent venues, events, availability, or opening hours."
        : "The nearby array is empty: do not invent or imply nearby venues, events, places, or opening hours. Suggest generic at-home or broadly local activities instead, and set nearbyUsed to false.",
      rainy ? "The forecast indicates rainy or wet conditions. Prefer indoor plans." : "Use the supplied forecast when choosing suitable activities.",
      "Use household preferences when relevant. Do not make bookings or roster changes.",
      "Input JSON: " + JSON.stringify(promptData),
    ].join("\n");
    let plannerResponse: Response;
    try {
      plannerResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: plannerPrompt }] }],
            generationConfig: { temperature: 0.65, maxOutputTokens: 1400, responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(30_000),
        },
      );
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === "TimeoutError";
      return jsonError(timedOut ? "Plan generation timed out. Please retry." : "Plan generation is temporarily unavailable.", 502, headers);
    }
    const upstreamData = await plannerResponse.json().catch(() => ({}));
    if (!plannerResponse.ok) return Response.json(upstreamData, {
      status: plannerResponse.status, headers: { ...headers, "Cache-Control": "no-store" },
    });
    const rawText = (upstreamData?.candidates?.[0]?.content?.parts || [])
      .filter((part: Record<string, unknown>) => typeof part.text === "string")
      .map((part: Record<string, unknown>) => String(part.text)).join("").trim();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.cards) || !parsed.cards.length) throw new Error("Missing cards");
    } catch {
      return jsonError("The planner returned an invalid response. Please retry.", 502, headers);
    }
    const cards = (parsed.cards as unknown[]).slice(0, Math.min(3, dateRows.length)).map((entry, index) => {
      const card = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
      const words = String(card.title || "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
      return {
        windowLabel: dateRows[index]?.windowLabel || String(card.windowLabel || ""),
        title: words.length >= 5 ? words.join(" ") : "Make time for something fun together",
        description: String(card.description || "Choose a simple activity to enjoy together.").slice(0, 360),
        nearbyUsed: Boolean(card.nearbyUsed && nearby.length),
      };
    });
    return Response.json({ cards }, { headers: { ...headers, "Cache-Control": "no-store" } });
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

  // Allow-list everything forwarded upstream. The client may not smuggle in
  // extra tools, unbounded output, or exotic generation settings: those are a
  // cost/abuse surface even for a signed-in user.
  const generationConfig: Record<string, unknown> = {};
  if (body.generationConfig !== undefined) {
    if (!body.generationConfig || typeof body.generationConfig !== "object" || Array.isArray(body.generationConfig)) {
      return jsonError("Invalid generation config.", 400, headers);
    }
    const supplied = body.generationConfig as Record<string, unknown>;
    const numericCaps: Record<string, [number, number]> = {
      temperature: [0, 2], topP: [0, 1], topK: [1, 100], maxOutputTokens: [1, 8192],
    };
    for (const [key, [min, max]] of Object.entries(numericCaps)) {
      if (supplied[key] === undefined) continue;
      const value = Number(supplied[key]);
      if (!Number.isFinite(value) || value < min || value > max) {
        return jsonError("Invalid generation config.", 400, headers);
      }
      generationConfig[key] = key === "maxOutputTokens" || key === "topK" ? Math.floor(value) : value;
    }
    if (supplied.responseMimeType !== undefined) {
      if (!["text/plain", "application/json"].includes(String(supplied.responseMimeType))) {
        return jsonError("Invalid generation config.", 400, headers);
      }
      generationConfig.responseMimeType = supplied.responseMimeType;
    }
  }

  let tools: unknown;
  if (body.tools !== undefined) {
    if (!Array.isArray(body.tools) || body.tools.length > 2) return jsonError("Invalid tools.", 400, headers);
    for (const tool of body.tools) {
      if (!tool || typeof tool !== "object" || Array.isArray(tool)) return jsonError("Invalid tools.", 400, headers);
      const keys = Object.keys(tool as Record<string, unknown>);
      if (keys.length !== 1 || keys[0] !== "functionDeclarations") return jsonError("Invalid tools.", 400, headers);
      const declarations = (tool as Record<string, unknown>).functionDeclarations;
      if (!Array.isArray(declarations) || declarations.length > 40) return jsonError("Invalid tools.", 400, headers);
      for (const declaration of declarations) {
        if (!declaration || typeof declaration !== "object" || Array.isArray(declaration)) return jsonError("Invalid tools.", 400, headers);
        const entry = declaration as Record<string, unknown>;
        if (!/^[a-z_][a-z0-9_]{0,63}$/.test(String(entry.name || ""))) return jsonError("Invalid tools.", 400, headers);
        if (entry.description !== undefined && String(entry.description).length > 2000) return jsonError("Invalid tools.", 400, headers);
        if (entry.parameters !== undefined && JSON.stringify(entry.parameters).length > 20000) return jsonError("Invalid tools.", 400, headers);
      }
    }
    tools = body.tools;
  }

  let toolConfig: unknown;
  if (body.toolConfig !== undefined) {
    const supplied = body.toolConfig as Record<string, unknown>;
    const calling = supplied?.functionCallingConfig as Record<string, unknown> | undefined;
    if (!supplied || typeof supplied !== "object" || Array.isArray(supplied) || !calling ||
      !["AUTO", "ANY", "NONE"].includes(String(calling.mode || "AUTO"))) {
      return jsonError("Invalid tool config.", 400, headers);
    }
    toolConfig = { functionCallingConfig: { mode: String(calling.mode || "AUTO") } };
  }

  const suppliedInstruction = body.systemInstruction && typeof body.systemInstruction === "object" && !Array.isArray(body.systemInstruction)
    ? body.systemInstruction as Record<string, unknown>
    : {};
  const suppliedParts = Array.isArray(suppliedInstruction.parts) ? suppliedInstruction.parts : [];
  if (suppliedParts.length > 10 ||
    suppliedParts.some((part) => !part || typeof part !== "object" ||
      typeof (part as Record<string, unknown>).text !== "string" ||
      String((part as Record<string, unknown>).text).length > 20000)) {
    return jsonError("Invalid system instruction.", 400, headers);
  }
  const upstreamBody = {
    systemInstruction: {
      parts: [
        ...suppliedParts,
        { text: "When the user explicitly requests a household change, call the matching tool straight away and do not stage a preview in chat. For deletions and expense edits the app itself shows the person a confirmation sheet before anything changes; accept a cancelled result without retrying, and never claim success until the tool returns success. Ask for clarification only if required details are missing or the target is ambiguous. For roster shift adds/edits, preserve strict overlap validation: if a conflict is returned, do not overwrite, retry around it, or ignore it; explain the conflict and that nothing was changed. Keep all household ownership, authentication and database permission checks intact." },
      ],
    },
    contents: body.contents,
    ...(tools !== undefined ? { tools } : {}),
    ...(toolConfig !== undefined ? { toolConfig } : {}),
    ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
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
