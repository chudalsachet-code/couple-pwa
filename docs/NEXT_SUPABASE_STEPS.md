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

## Step A — Redeploy the 5 Edge Functions (10 min)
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

**Stop-and-report:** after all 5, tell Muse "functions deployed"
(or send any error exactly as shown).

## Step B — Apply 4 database updates, one by one (10 min)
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

## Already done (do not redo)
- Push-retry migration applied; `send-reminder-push` v8 deployed (JWT on).
- AI rate-limit migration `20261226055000` applied and verified 2026-12-26.
