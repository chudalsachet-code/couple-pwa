# Apply the Installments update in Supabase (beginner guide)

**What this does, in plain words:** the Bills tab now has an
**Installments** section (Afterpay-style plans: total amount, each
payment, daily/weekly/fortnightly/monthly, next payment, progress).
The app already works without this step — until you apply it, plan
details are stored in a hidden tag on the bill name. This one SQL file
gives plans proper database columns and cleans up any hidden tags.

**Time needed:** about 3 minutes. **You need:** your Supabase login.

---

## Step 1 — Open the SQL Editor

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your project (the one the app uses — `couple-roster`).
3. In the left sidebar, click **SQL Editor**.
4. Click **New query**. You should see a big empty text box.

## Step 2 — Paste and run

1. Open this file in GitHub (couple-pwa repo, `main` branch):
   `supabase/migrations/20261227090000_installment_plans.sql`
2. Click the **copy** button (top-right of the file view), or click in
   the file, select all (Ctrl+A / Cmd+A), copy (Ctrl+C / Cmd+C).
3. Back in the SQL Editor, click in the empty box and paste
   (Ctrl+V / Cmd+V).
4. Click the green **Run** button (bottom-right), or Ctrl+Enter / Cmd+Enter.

**What success looks like:** "Success. No rows returned" under the
editor. That means it worked — you're done.

**If you see a red error:** stop. Do not run anything else. Screenshot
the error and send it to Muse.

## Do NOT

- Do not run the rollback file (`supabase/rollback/...`). Emergencies only.
- Do not run `supabase db push` or any other migration file.
- Do not paste any secret keys anywhere. This step needs no keys.

## Check it worked (optional, 30 seconds)

In the app: Bills → **Installments** → **+** → add a test plan
(e.g. Total 100, Each payment 25, Fortnightly, Next payment tomorrow).
You should see "4 payments · $100.00 left · ends …" in the form, and
the plan card with progress and next payment. Delete the test plan after.
