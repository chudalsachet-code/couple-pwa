# AI assistant (Gemini) setup

The browser calls the Supabase Edge Function so the Gemini API key never reaches the client.

## Runtime and trust boundaries

- The deployed Edge Function slug is `dynamic-processor`; its tracked source is `supabase/functions/gemini-proxy/index.ts`.
- `js/config.js` enables the proxy with `AI_PROXY_ENABLED: true`. The browser calls `/functions/v1/dynamic-processor`.
- JWT verification stays enabled. The function independently verifies the bearer token with Supabase Auth, checks the account approval status, enforces an exact GitHub Pages origin, caps request bodies at 8 MiB, limits conversation contents, restricts model names, and applies a best-effort per-user rate limit.
- The shared AI request quota is enforced by the database-backed `public.consume_ai_proxy_rate_limit` RPC (15 requests per authenticated user per 60 seconds), using the private RLS-enabled counter table added by PR #40. It is shared across Edge Function isolates and fails closed if the quota check is unavailable; it is an abuse-control measure, not a billing guarantee.
- The proxy forwards Gemini responses and tool definitions. It does not execute database mutations itself.
- AI tools are dispatched by the explicit allow-list in `js/ai.js` using the signed-in browser Supabase client. Database permissions and RLS are the authority for reads and writes. All explicit write requests are executed directly by the authenticated browser client; the proxy only forwards model responses and never executes database mutations. Shift additions and edits still pass through the existing database overlap validation.
- Household membership is therefore enforced at the database boundary for each table operation, rather than inferred from prompt text or trusted model output.

## Secrets

- Required Edge Function secret: `GEMINI_API_KEY`.
- Optional secret: `GEMINI_ALLOWED_MODELS`.
- Never put the Gemini API key, Supabase service-role key, VAPID private key, or push cron secret in `js/config.js` or any other browser-delivered file.
- The public VAPID key is safe to keep in `js/config.js`.

## Deployment notes

- Keep JWT verification enabled when deploying `dynamic-processor`.
- The allowed browser origin is currently hard-coded as `https://chudalsachet-code.github.io`; update it deliberately if the app's hosting origin changes.
- The tracked source filename is `gemini-proxy/index.ts` for historical reasons; the production function slug is `dynamic-processor`. Deploy the source under that existing slug to update the live function.
- Gemini model availability and Google-side quota/billing are controlled by Google. The function's allow-list must include any model selected by the client.


## Off Days & Plans

The Home page planner calls `dynamic-processor` with `mode: "off-day-planner"`. It uses the separate per-user `public.consume_ai_proxy_intent_rate_limit` RPC (6 calls per rolling hour), so normal AI chat retains the existing 15-per-minute quota. Apply `supabase/migrations/20261225190000_off_day_planner_rate_limit.sql` before deploying `supabase/functions/gemini-proxy` under the `dynamic-processor` slug. The new RPC is private-table-backed, caller-bound through `auth.uid()`, RLS-enabled and does not require a service-role key or new secret.

Nearby place discovery is optional and uses the public no-key OpenStreetMap Overpass endpoint configured in `js/config.js`; it returns named points of interest, not event listings or opening-hour data. The browser only calls it when geolocation permission is already granted and a cached weather position exists. Nearby results are cached for 45 minutes; AI suggestions are cached per household/date/weather bucket for two hours. The model receives a suburb/locality label only, never coordinates or a street address. Disable the upstream lookup with `OFF_DAYS_NEARBY_ENABLED: false` or disable the entire section with `OFF_DAYS_PLANS_ENABLED: false`.
