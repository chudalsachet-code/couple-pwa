# Gemini proxy configuration

The browser app is configured to use this function exclusively. Do not put a Gemini API key in `js/config.js`, browser storage, or client-side code.

Before deploying this function, configure these Edge Function secrets in the Supabase project:

- `GEMINI_API_KEY`: the Google AI Studio API key.
- `AI_ALLOWED_ORIGINS`: comma-separated exact browser origins, including scheme and port where applicable (for example, `https://your-app.example,https://www.your-app.example`). Do not use `*`.
- `GEMINI_ALLOWED_MODELS` (optional): comma-separated model IDs. Defaults to `gemini-3.5-flash-lite`.

The function expects the normal Supabase Edge Function JWT verification to remain enabled (the platform default). It also validates the user session, checks the app's account approval record, applies a per-user in-memory request limit, limits request size and conversation shape, restricts model IDs, and times out upstream requests.

The in-memory rate limit is best-effort per function instance, not a globally coordinated quota. Configure provider-side quotas/alerts as an additional cost control.

The existing production function is deployed under the Supabase function slug `dynamic-processor` (its display name is `gemini-proxy`). Deploy this source to the explicit slug `dynamic-processor` so the current endpoint is replaced; do not assume the source folder name is the deployed slug. Deployment and secret configuration are intentionally not performed by this repository change. Confirm the deployed function slug, allowed production origins, model availability, and secrets before enabling the updated app in production.
