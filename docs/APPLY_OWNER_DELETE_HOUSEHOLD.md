# Delete a household + all its users (owner only, beginner guide)

**What this does:** in Admin → Households, "Delete household + all users"
permanently deletes that household, all its data (shifts, bills, shopping,
chat, settings, income), and every member's login account. It asks you to
type the exact household name and enter your own password first. A household
containing an app owner (including you) cannot be deleted this way, so you
can never lock yourself out.

The button is already in the app, but it needs one new Supabase Edge
Function before it can work. Until you do this, tapping it deletes nothing
and shows a "not set up yet" message.

**Time needed:** about 4 minutes. **You need:** your Supabase login.

## Step 1 — Create the function
1. Go to supabase.com/dashboard and sign in. Open your project.
2. Left sidebar: **Edge Functions** → **Deploy a new function** →
   **Via Editor** (wording may say "Create function").
3. Name it exactly: `owner-delete-household`
4. Delete everything in the editor box.

## Step 2 — Paste the code
1. In GitHub (couple-pwa repo, `main`), open
   `supabase/functions/owner-delete-household/index.ts`.
2. Click the copy button (top-right of the file), or select all + copy.
3. Paste into the Supabase editor. Click **Deploy**.

## Step 3 — Check JWT is ON
1. Open the deployed `owner-delete-household` function → **Settings**
   (or Details).
2. **Verify JWT** / "Enforce JWT verification" must be **ON**.
   If it is off, turn it on and save/redeploy.

## Step 4 — Also create the income table (same visit, 2 minutes)
So saved income is shared read-only with your partner and survives logout
and phone changes:
1. Left sidebar: **SQL Editor** → **New query**.
2. In GitHub open `supabase/migrations/20261227180000_member_income.sql`,
   copy everything, paste, click **Run**.
3. Success = **"Success. No rows returned"**.
4. Open the app → Bills once. Your saved income uploads by itself;
   your partner then sees it read-only. Only you can change yours.

> Do NOT run `supabase db push`. Paste these files one at a time only.
> Red error anywhere? Stop, screenshot it, send it to Muse.

## Check it worked
Admin → Households → expand a test household → "Delete household + all
users" → type its exact name → your password. It and its users disappear
from Admin → Households and Admin → Accounts.
