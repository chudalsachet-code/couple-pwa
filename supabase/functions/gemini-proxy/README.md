# Gemini proxy configuration

The browser app is configured to use this function exclusively. Do not put a Gemini API key in `js/config.js`, browser storage, or client-side code.

Before deploying this function, configure these Edge Function secrets in the Supabase project:

- `GEMINI_API_KEY`: the Google AI Studio API key.
- `GEMINI_ALLOWED_MODELS` (optional): comma-separated model IDs. Defaults to `gemini-3.5-flash-lite`.

The function expects normal Supabase Edge Function JWT verification to remain enabled (the platform default). It validates the user session, account approval and suspended-account status, limits request size and conversation shape, restricts model IDs, sanitizes caller-supplied Gemini options (only plain function declarations, capped output tokens — no grounding/URL-fetch/code-execution tools), hides raw provider errors, and times out upstream requests.

The request quota is enforced by `public.consume_ai_proxy_rate_limit`, which atomically tracks one rolling 60-second window per authenticated user in `private.ai_proxy_rate_limits`. The current limit is 15 requests per user per 60 seconds and is shared across Edge Function isolates. The quota check fails closed with HTTP 503 if the database check fails; rate-limited requests receive HTTP 429 and a `Retry-After` value.

No service-role key or new secret is needed. The Edge Function calls the quota RPC with the same verified user's JWT. The backing table is in the non-exposed `private` schema, has RLS enabled, and grants no direct table access to application roles. Keep provider-side quotas/alerts as an additional cost control.

The existing production function is deployed under the Supabase function slug `dynamic-processor` (its source folder/display name is `gemini-proxy`). Roll out this change in order: (1) apply the matching database migration, (2) deploy this source under the explicit slug `dynamic-processor`, and (3) smoke-test an authenticated request before relying on the durable quota. Do not deploy the Edge Function before the database migration; without the RPC, the fail-closed check returns HTTP 503. The current app already calls this slug, so do not change the client endpoint or rotate secrets for this update. No deployment or secret change is performed by this repository change.
