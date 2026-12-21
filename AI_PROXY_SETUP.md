# AI service note

The current frontend configuration has `AI_PROXY_ENABLED: false` because the shared Gemini proxy previously returned HTTP 404. The app has been restored to its previous per-device Gemini API key flow. Open AI → AI settings / Set API key and save a Gemini API key on each device. The key is stored in that browser's local storage and is not shared between devices.

The Edge Function source is retained for a future shared-proxy deployment, but it is not used by this build. To use a shared server-side key later, deploy the function, configure `GEMINI_API_KEY`, verify its live URL and auth flow, and only then set `AI_PROXY_ENABLED: true`. Do not enable it before verifying the endpoint.
