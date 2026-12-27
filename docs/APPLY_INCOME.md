# Share your income with your household (optional, beginner guide)

**What this does, in plain words:** the Bills tab now has a
**Money in, money out** section. Each person enters their own
fortnightly income and pay day, and the app shows income, spending,
where it went, and how much was saved this fortnight / month / year.

The app already works without this step — your income is saved on
your own phone. This one SQL file lets your partner see your income
(read-only) on their phone too, and keeps it if you change phones.
Only you can ever change your own income.

**Time needed:** about 3 minutes. **You need:** your Supabase login.

---

## Step 1 — Open the SQL Editor

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your project (the one the app uses — `couple-roster`).
3. In the left sidebar, click **SQL Editor**.
4. Click **New query**. You should see a big empty text box.

## Step 2 — Paste and run

1. Open this file in GitHub (couple-pwa repo, `main` branch):
   `supabase/migrations/20261227180000_member_income.sql`
2. Click the **copy** button (top-right of the file view), or click in
   the file, select all (Ctrl+A / Cmd+A), copy (Ctrl+C / Cmd+C).
3. Back in the SQL Editor, click in the empty box and paste
   (Ctrl+V / Cmd+V).
4. Click the green **Run** button (bottom-right), or Ctrl+Enter / Cmd+Enter.

**Success looks like:** “Success. No rows returned” under the box.
**If you see a red error:** stop, take a screenshot, and send it to
Muse. Do not run anything else.

> ⚠️ Do **not** run `supabase db push` in a terminal for this.
> Paste this one file in the SQL Editor only, exactly as above.

## Step 3 — Check it worked

1. Open the app → **Bills** → **Money in, money out**.
2. Tap **Add** next to “My income”, enter your fortnightly income
   and your pay day, tap **Save**. You should see “Income saved.”
3. Your partner opens Bills on their phone: your income shows
   read-only next to their name. They add their own the same way.

That's it. Nothing else to do.
