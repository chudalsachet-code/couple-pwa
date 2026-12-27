# Apply the Split / Paid-by update in Supabase (beginner guide)

**What this does, in plain words:** in the app, "Paid by" is now always
you, split is optional and never pre-selected (tick other household
members only if you want to share; nobody ticked means just you), and
nobody can edit someone else's expense or bill. The app
already enforces this. This one SQL file makes the database enforce it
too, so it holds even against a tampered client.

**Time needed:** about 3 minutes. **You need:** your Supabase login.
The app works before you do this — do it when convenient.

---

## Step 1 — Open the SQL Editor

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your project (the one the app uses — `couple-roster`).
3. In the left sidebar, click **SQL Editor**.
4. Click **New query**. You should see a big empty text box.

## Step 2 — Paste and run

1. Open this file in GitHub (couple-pwa repo, `main` branch):
   `supabase/migrations/20261227130000_own_behalf_split_paid_by.sql`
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

In the app: Bills → **+ Add transaction** → **One-time**. "Paid by"
should show your name with no dropdown, and "Split with (optional)"
should list only the other household members, none ticked. Save a $1
test without ticking anyone — it should save as just you, no error —
then delete it.
