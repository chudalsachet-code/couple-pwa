// Attachment and upstream-payload rules, shared by the Edge Function and the Node tests.
//
// The proxy must never forward caller-supplied Gemini options verbatim: an
// approved account could otherwise enable paid grounding / URL fetching /
// code execution, request many candidates, or set a huge output-token cap
// and burn the shared API quota. Only the shapes the app itself sends pass.
export const MAX_IMAGE_BYTES = 5.5 * 1024 * 1024;
export const MAX_IMAGES = 4;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_OUTPUT_TOKENS = 4096;

// Part keys the app legitimately sends (text, one photo, tool calls/results,
// plus Gemini's own thought-signature echo on a function-call turn).
const ALLOWED_PART_KEYS = new Set([
  "text", "inlineData", "inline_data", "functionCall", "functionResponse",
  "thought", "thoughtSignature",
]);

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Returns "" when every attachment/part is allowed, otherwise { message, status }.
export function checkAttachments(contents) {
  let images = 0;
  for (const entry of contents) {
    for (const part of entry.parts) {
      if (!isObject(part) || !Object.keys(part).length) {
        return { message: "Invalid conversation message format.", status: 400 };
      }
      for (const key of Object.keys(part)) {
        if (!ALLOWED_PART_KEYS.has(key)) {
          return { message: "That message part is not accepted.", status: 415 };
        }
      }
      if ("text" in part && typeof part.text !== "string") {
        return { message: "Invalid conversation message format.", status: 400 };
      }
      const inline = part.inlineData || part.inline_data;
      if (!inline) continue;
      images += 1;
      if (images > MAX_IMAGES) return { message: "Too many images in one request.", status: 413 };
      if (!isObject(inline) || !IMAGE_TYPES.includes(inline.mimeType || inline.mime_type)) {
        return { message: "Only JPG, PNG or WebP images are accepted.", status: 415 };
      }
      if (typeof inline.data !== "string" || !inline.data ||
        inline.data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(inline.data)) {
        return { message: "That image is too large or damaged.", status: 413 };
      }
    }
  }
  return "";
}

// Only temperature + a capped output length survive; everything else
// (candidateCount, thinkingConfig, response modalities, seed, ...) is dropped.
export function sanitizeGenerationConfig(value) {
  const input = isObject(value) ? value : {};
  const temperature = Number(input.temperature);
  const maxOutputTokens = Number(input.maxOutputTokens);
  return {
    temperature: Number.isFinite(temperature) ? Math.min(2, Math.max(0, temperature)) : 0.2,
    maxOutputTokens: Number.isInteger(maxOutputTokens) && maxOutputTokens > 0
      ? Math.min(maxOutputTokens, MAX_OUTPUT_TOKENS)
      : MAX_OUTPUT_TOKENS,
  };
}

// Only plain function declarations survive. Grounding (googleSearch),
// urlContext, codeExecution and friends are rejected, not forwarded.
export function sanitizeTools(value) {
  if (value === undefined || value === null) return { tools: undefined };
  if (!Array.isArray(value) || value.length > 4) return { error: "Invalid tools." };
  let declarations = 0;
  for (const tool of value) {
    if (!isObject(tool) || Object.keys(tool).some((key) => key !== "functionDeclarations")) {
      return { error: "Only app functions are enabled for the assistant." };
    }
    if (!Array.isArray(tool.functionDeclarations)) return { error: "Invalid tools." };
    declarations += tool.functionDeclarations.length;
    for (const declaration of tool.functionDeclarations) {
      if (!isObject(declaration) || typeof declaration.name !== "string" ||
        !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(declaration.name)) {
        return { error: "Invalid tools." };
      }
    }
  }
  if (declarations > 64 || JSON.stringify(value).length > 65536) return { error: "Invalid tools." };
  return { tools: value };
}

export function sanitizeToolConfig(value) {
  const mode = isObject(value) && isObject(value.functionCallingConfig)
    ? String(value.functionCallingConfig.mode || "AUTO")
    : "AUTO";
  return { functionCallingConfig: { mode: ["AUTO", "ANY", "NONE"].includes(mode) ? mode : "AUTO" } };
}

// The app sends one ~5 KB instruction part. Cap count and size so the
// system prompt cannot become a second, unbounded conversation.
export function sanitizeSystemParts(value) {
  const parts = isObject(value) && Array.isArray(value.parts) ? value.parts : [];
  const texts = parts
    .filter((part) => isObject(part) && typeof part.text === "string" && Object.keys(part).length === 1)
    .map((part) => part.text);
  if (texts.length !== parts.length || texts.length > 4 ||
    texts.reduce((sum, text) => sum + text.length, 0) > 32768) {
    return { error: "Invalid system instruction." };
  }
  return { parts: texts.map((text) => ({ text })) };
}
