// Shared AI proxy client: one place for the dynamic-processor call.
// Callers pass prompt parts + system text; reply must be JSON only.
(function () {
  function extractJson(raw) {
    const text = String(raw || '');
    const starts = [text.indexOf('{'), text.indexOf('[')].filter(i => i >= 0);
    if (!starts.length) throw new Error('No JSON in AI reply');
    const start = Math.min(...starts);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    return JSON.parse(text.slice(start, end + 1));
  }
  async function callJson({ parts, system, temperature = 0.1, maxOutputTokens = 300, timeout = 45000 } = {}) {
    if (!window.APP_CONFIG?.AI_PROXY_ENABLED) throw new Error('AI off');
    const session = await window.supabaseClient?.auth?.getSession?.();
    const token = session?.data?.session?.access_token;
    if (!token) throw new Error('Sign in again');
    const res = await fetch(`${window.APP_CONFIG.SUPABASE_URL}/functions/v1/dynamic-processor`, {
      method: 'POST',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: window.APP_CONFIG.SUPABASE_ANON_KEY },
      body: JSON.stringify({
        model: 'gemini-3.5-flash-lite',
        contents: [{ role: 'user', parts }],
        systemInstruction: { parts: [{ text: system || 'Reply JSON only.' }] },
        generationConfig: { temperature, maxOutputTokens },
      }),
    });
    if (!res.ok) throw new Error('AI failed');
    const data = await res.json().catch(() => ({}));
    const raw = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    return extractJson(raw);
  }
  window.AIClient = { callJson, extractJson };
})();
