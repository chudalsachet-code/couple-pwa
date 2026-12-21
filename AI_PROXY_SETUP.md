# Shared AI service setup

This project now supports a shared Gemini proxy so users do not enter an API key on every device. The key is stored only as a Supabase Edge Function secret, never in the public website.

1. In Supabase Dashboard → Edge Functions → Secrets, add `GEMINI_API_KEY` with the Google AI Studio key. Do not paste it into GitHub or `js/config.js`.
2. From the project root, deploy the function: `supabase functions deploy gemini-proxy`.
3. Confirm the function has JWT verification enabled (the default).
4. `js/config.js` has `AI_PROXY_ENABLED: true`; the AI view will use the shared function for all signed-in devices.

Gemini API access is not guaranteed to be free. Google may offer a free quota for eligible models/accounts, but quotas, availability and billing are controlled by Google. The proxy centralizes the key; it does not remove usage limits or charges.
