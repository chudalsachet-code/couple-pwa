# AI assistant (Gemini) setup

The app calls a Supabase Edge Function so the Gemini API key never reaches the browser.

- `js/config.js` has `AI_PROXY_ENABLED: true`; `js/ai.js` calls `/functions/v1/dynamic-processor`.
- The deployed function **slug is `dynamic-processor`**. Its source is `supabase/functions/gemini-proxy/index.ts`
  (same code; verified identical on 2026-12-22). Deploy with:
  `supabase functions deploy gemini-proxy --no-verify-jwt=false --project-ref <ref>` using the slug you want live,
  or deploy the same file under the name `dynamic-processor`.
- Secret: `GEMINI_API_KEY` (Supabase → Edge Functions → Secrets). Optional: `GEMINI_ALLOWED_MODELS`.
- JWT verification stays ON. Allowed browser origin is hard-coded in `allowedOrigins()` — update it if the site moves.
- Roster-photo import accepts JPG, PNG and WebP up to 8 MB and always asks for confirmation before adding shifts.
- Gemini may have a free quota but billing/limits are controlled by Google.
