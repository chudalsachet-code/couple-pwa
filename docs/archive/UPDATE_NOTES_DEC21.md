DO NOT FOLLOW — historical archive only. Current steps: docs/NEXT_SUPABASE_STEPS.md

# Our Roster — follow-up UI and reliability update

## Included
- Personal next-shift banner addresses the signed-in user by name and shows the shift date in DD-MM-YYYY format.
- Independent next-shift and calendar weather toggles; either can be enabled without enabling the other.
- Calendar note marker is a high-contrast bell-style icon positioned partly outside the day tile.
- Added local calendar plan markers (star, heart, travel, birthday, important, event) with optional note and clear action. These markers are saved in this browser/device only.
- Added a Today jump control and a Date / All Shifts & Events header.
- Shift action is now labelled Edit and has an explanatory tooltip; company/label remains editable in the edit form.
- Pay-cycle controls are rendered only for the signed-in person, for companies appearing in that person's shift roster.
- Date strings in roster, pay shift details, history, reminders and AI reminder confirmations use DD-MM-YYYY. Native date/time picker appearance remains controlled by the device/browser.
- AI restored to the per-device Gemini API-key flow because the shared proxy returned 404. Model default is Gemini 2.5 Flash.
- AI roster photo picker now allows selecting a photo from Files/Photos as well as taking a new photo. The AI instructions require a complete multi-shift draft and explicit confirmation before adding shifts.
- AI send button is aligned at the right of the composer.
- Navigation order is Pay, Shopping, Roster, AI, Reminders, History, with clearer icon labels.
- Service worker cache version incremented to force updated assets.

## Notes / limitations
- AI per-device API keys must be added separately on each device while the proxy is disabled. Do not enable the proxy until the Edge Function is deployed and its endpoint has been verified.
- Calendar plan markers are local to the current browser; they are not yet synchronized between household devices.
- The service worker caches the app shell for offline launch, but live Supabase data changes still require a network connection. Full offline shift drafting and later synchronization need a separate conflict-safe data queue.
- A synced spending tracker and secure household invitations require new Supabase tables, RLS policies and migration testing. They are not silently added by this UI-only update.
