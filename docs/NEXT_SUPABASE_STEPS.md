# Your Supabase steps — do these in order (beginner guide)

Muse is not connected to your Supabase, so only you can do these.
The app keeps working before, during, and after — nothing breaks if you
stop halfway. Total time: about 20–30 minutes. Do them in this order.

## What NOT to do (important)
- Do **not** run `supabase db push`, replay, or reset. Ever.
- Do **not** create a new Edge Function called `gemini-proxy`.
- Do **not** paste any secret keys into chat or GitHub.
- Do **not** run the rollback files. They are only for emergencies.
- If anything shows a red error: **stop, copy the exact error, and send
  it to Muse.** Do not keep going to the next step.

## Step A — Redeploy the Edge Functions (10 min)
For **each** function in the table:
1. Supabase Dashboard → **Edge Functions** (left menu).
2. Click the function name (the "Deploy as" name in the table).
3. Deploy a new version: replace **all** the code with the file from
   GitHub: repo → `supabase/functions/<folder>/index.ts` (copy everything,
   paste over the old code). Paste the single `index.ts` only — every
   function is self-contained, ignore any other files in the folder.
4. Check the **JWT verification** toggle matches the table.
5. Click **Deploy**. Success = green confirmation, version number goes up.

| Code folder in GitHub | Deploy as (existing name) | JWT verification |
|---|---|---|
| `supabase/functions/gemini-proxy/` | `dynamic-processor` | **ON** |
| `supabase/functions/send-reminder-push/` | `send-reminder-push` | **ON** |
| `supabase/functions/weekly-briefing/` | `weekly-briefing` | **OFF** |
| `supabase/functions/delete-account/` | `delete-account` | **ON** |
| `supabase/functions/owner-delete-user/` | `owner-delete-user` | **ON** |
| `supabase/functions/owner-delete-household/` | `owner-delete-household` (create new, Via Editor) | **ON** |

**Stop-and-report:** after all 6, tell Muse "functions deployed"
(or send any error exactly as shown).

## Step B — Already applied 2026-12-26 (do not re-run)
These 4 were hand-applied and recorded in MIGRATION_RECONCILIATION. Skip this step unless Muse asks you to check.
<!-- original instructions kept for reference

For **each** file below, in this exact order:
1. Open the file in GitHub, copy **everything** in it.
2. Supabase Dashboard → **SQL Editor** → **New query**.
3. Paste, then click **Run**.
4. Success looks like: **"Success. No rows returned"** (green).
5. Only then move to the next file.

Order:
1. `supabase/migrations/20261226230000_delete_my_account_rate_limit.sql`
   (stops password guessing on account deletion)
2. `supabase/migrations/20261226230100_owner_delete_user_reauth_locked.sql`
   (owner re-enters password; last owner protected)
3. `supabase/migrations/20261226230200_delete_loan_atomic.sql`
   (loan delete becomes all-or-nothing)
4. `supabase/migrations/20261226230300_paid_by_id.sql`
   (settle-up matches people by ID, not just name)

**Stop-and-report:** if any file errors, stop there and send Muse the
exact error + which file. The app still works; later files can wait.

-->
## Step C — Smoke tests on your phone (5 min)
1. Close the app fully, reopen, tap **Update** if shown.
2. Ask the AI one question — it should reply normally.
3. Set a reminder 2 minutes ahead — push should arrive.
4. Add a small bill, check settle-up, delete the bill.
5. Tell Muse the results.

## Step D — Optional, later: schema baseline
Only if you have the Supabase CLI set up:
```bash
supabase link --project-ref <your-project-ref>
supabase db dump --linked --schema public -f couple-pwa-baseline.sql
supabase migration list --linked
```
Send Muse `couple-pwa-baseline.sql` + migration-list output.
Do **not** apply the dump anywhere.

## Step E — Four optional upgrades, in this order (3 min each, no rush)
The app works without all four. Do one, some, or none — one at a time,
same taps each: GitHub file → copy everything → Supabase **SQL Editor**
→ **New query** → paste → **Run**. Success = "Success. No rows returned".
Red error = stop, screenshot, send to Muse. Never `supabase db push`.

1. **Installments** — proper storage for installment plans instead of a
   hidden tag on the bill name.
   File: `supabase/migrations/20261227090000_installment_plans.sql`
   (Guide: `docs/APPLY_INSTALLMENTS.md`)
2. **Split / Paid by** — the database itself enforces "Paid by is always
   you, split is optional, nobody edits someone else's bill".
   File: `supabase/migrations/20261227130000_own_behalf_split_paid_by.sql`
   (Guide: `docs/APPLY_SPLIT_PAID_BY.md`)
3. **My income** — your fortnightly income survives logout and phone
   changes, and your partner sees it read-only. Only you can change yours.
   File: `supabase/migrations/20261227180000_member_income.sql`
   (Guide: `docs/APPLY_INCOME.md`)
   After running it, open the app → Bills once: your saved income uploads
   by itself, no re-typing.
4. **Food & calories** — prepares food entries to sync across phones
   later. Until then they stay on your phone. Meal photos are never
   stored anywhere, with or without this step.
   File: `supabase/migrations/20261227190000_food_log.sql`
   (Guide: `docs/APPLY_FOOD.md`)

## Step F — Life features sync (optional, 3 min)
Goals, budgets, borrowed, chores, pantry, documents, free days and
date ideas work on your phone without this. Applying it prepares sync.
File: `supabase/migrations/20261228180000_life_features.sql`
(Guide: `docs/APPLY_LIFE.md`) — same 5 taps as Step E.

## Step G — Owner: delete a household + all its users
Needs the new `owner-delete-household` Edge Function from Step A
(JWT **ON**). Full beginner guide: `docs/APPLY_OWNER_DELETE_HOUSEHOLD.md`.
Until it is deployed, the Admin button deletes nothing and says so.
A household containing an app owner (including you) cannot be deleted
this way, so you can never lock yourself out.

## Note — leaked-password protection
Supabase's leaked-password protection needs a paid plan; if yours does
not allow it, leave it off. The app now asks new accounts for a 12+
character password that is not used anywhere else — that is the
protection that matters most. Nothing for you to do here.

## Already done (do not redo)
- Push-retry migration applied; `send-reminder-push` v8 deployed (JWT on).
- AI rate-limit migration `20261226055000` applied and verified 2026-12-26.
