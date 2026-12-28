DO NOT FOLLOW — historical archive only. Current steps: docs/NEXT_SUPABASE_STEPS.md

# Our Roster — update notes (21 Dec 2026, v28)

1. **AI model** – any saved Gemini 1.x/2.x model is replaced by `gemini-3.5-flash-lite`; a "no longer available" reply now auto-switches to the default and retries once. Edge-function default model corrected too.
2. **Top-right menu (•••)** – History, **Edit labels**, Log out. Closes on outside tap / Esc. Edit labels renames a company/event title across all of *your* entries (per type); pay rates, pay cycles and colours follow the rename.
3. **Next shift** – icon and "NEXT SHIFT" share one row.
4. **Weather** – standalone button removed; "Turn on / Turn off" link lives inside the weather card.
5. **Calendar** – smaller Prev/Next; icon-only weather toggle (☀️ on, 🌙 off).
6. Removed the "Date" caption beside Today.
7. **New entry types** – Plan, Personal, Travel, Birthday, Other (plus Shift/Event/Appointment). Stored in the shared `shifts` table so they sync; they appear in the day list, summary and calendar, and can be edited/deleted. Old device-only date marks can be moved to shared with one tap.
8. **Time pickers** – larger buttons and an iOS-style bottom sheet with 50px targets.
9. **Refresh** – spinner, re-pulls settings + page data, shows Synced/Offline and an error toast; also refreshes quietly when the app returns to the foreground or reconnects.
10. Reminders – separate Date and Time fields sized for iPhone.
11. Pay cycle date/frequency fields resized (48px, 16px text).
12. Cart and bell are now crisp SVG icons in the nav and page headings.

Bug fixes found on the way: editing an Event/Appointment (or AI update) used to reset its type to Shift; a history-log failure could make a saved shift look failed (risking duplicates); double-tap on Save could create duplicates; app could hang on boot if the service worker never settled. Delete now asks for confirmation.
