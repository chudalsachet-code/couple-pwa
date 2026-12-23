# Advanced household AI

## Included

- Dedicated AI workspace at the account menu and `/?tab=ai`.
- Floating assistant remains available from the launcher.
- Account-scoped local conversation archive with title search, continue, new chat and delete.
- Weekly briefing generated automatically when the AI page is opened after seven days (requires the AI proxy to be enabled).
- Household briefing across roster, scheduled hours, gross pay estimates, expenses, shopping and reminders.
- Expense analysis by category and payer, period comparison and an explicitly labelled 50/50 equal-split estimate.
- AI tools for expense creation/edit/deletion, calendar event creation/editing, roster changes, shopping and reminders.
- Explicit AI write requests execute immediately after required-field, target and database checks; shift adds/edits still block on the existing time-overlap validation.
- Explicitly requested roster-photo imports execute directly for valid rows; unreadable or ambiguous fields are clarified first.

## Privacy and data boundaries

Conversation archives are stored in browser local storage under the signed-in user's account ID. They are not uploaded to Supabase and are not synced between devices. The app clears its `couple_pwa_` local storage when signing out. Do not store highly sensitive information in AI conversations.

Shared household records continue to use the app's existing Supabase tables and RLS policies. This feature does not add tables or modify authentication/RLS policies.

## Proactive briefing behaviour

The weekly briefing is generated on the first visit to the AI page after seven days, provided the secure Gemini proxy is enabled. It is a client-triggered check; it does not run while the app is closed and does not send a scheduled push notification. True scheduled push briefings require a separately deployed, authenticated scheduled Edge Function/cron job and a push-subscription delivery integration.

## Earnings and expense caveats

- Pay values are gross estimates based on saved rates and rostered hours. They do not calculate tax, overtime, allowances, award penalties, unpaid breaks or take-home pay.
- The settle-up figure assumes an equal 50/50 split of all expenses in the selected period. It is not a debt ledger and should not be treated as an agreed reimbursement.
- A missing roster entry does not prove a person is free.
- AI writes execute immediately when the user's request is explicit and the target/details are unambiguous. The app still enforces existing database ownership/RLS checks. Shift additions and edits run the existing strict overlap check and are rejected with a clear conflict message if they overlap.

## Deployment checks

1. Deploy the current static app files to the hosting branch.
2. Ensure the existing authenticated Gemini proxy is enabled and its allowed model configuration matches `js/ai.js`.
3. Test with two separate household accounts: confirm each account sees only its own local conversation history on that device.
4. Test all write previews and cancellation paths before confirming production use.
5. Test roster photo extraction with readable and partially obscured photos; always review the extracted batch.
6. If scheduled push briefings are required, implement and deploy the scheduled backend separately. No scheduled Edge Function or database cron job is deployed by this change.
