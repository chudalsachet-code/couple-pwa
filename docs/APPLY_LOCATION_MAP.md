# Turn on the Family map in Supabase (beginner guide)

**What this does, in plain words:** adds one new table that holds each
person's latest location **only if they turn on "Share my location"** in the
app. Only the household owner can see the map. Turning sharing off deletes
that person's location. Nothing else changes.

**Time needed:** about 5 minutes. **You need:** your Supabase login.

---

## Step 1 — Open the SQL Editor

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your project (the one the app uses — `couple-roster`).
3. In the left sidebar, click **SQL Editor**.
4. Click **New query**. You should see a big empty text box.

## Step 2 — Paste the setup and run it

1. Open this file in GitHub:
   `supabase/migrations/20261226220000_member_locations.sql`
   (in the couple-pwa repo, `main` branch).
2. Click the **copy** button on GitHub (top-right of the file view), or
   click inside the file, select all (Ctrl+A / Cmd+A), copy (Ctrl+C / Cmd+C).
3. Back in the Supabase SQL Editor, click in the empty box and paste.
4. Click the green **Run** button (or press Ctrl+Enter / Cmd+Enter).

**What success looks like:** "Success. No rows returned" under the editor.

**If you see a red error:** stop. Screenshot it (or copy the text) and send
it to Muse. A failed run changes nothing.

## Step 3 — Check it worked (30 seconds)

1. Click **New query** again, paste this, click **Run**:

```sql
select
  to_regclass('public.member_locations') is not null as table_ready,
  (select count(*) from pg_policies
    where schemaname = 'public' and tablename = 'member_locations') as policies;
```

2. You should see **table_ready = true** and **policies = 5**.

## Step 4 — Test on phones

1. Close the app fully and reopen it (so the new version loads).
2. On **each person's phone**: More menu (top right) → turn on
   **Share my location** → tap **Allow** when the phone asks.
   Status should say **On · updated …**.
   - If it says "Permission denied": open the phone's Settings, allow
     Location for the app/browser, then turn the toggle on again.
   - Sharing works while the app is open. iPhones pause it in background.
3. On the **owner's phone only**: More menu → **Family map**.
   You should see each sharing person as a pin, with "updated … ago".
   Other members will not see the Family map button at all.
4. Turn sharing off on one phone — their pin disappears (tap Refresh).

## Step 5 — Tell Muse

Reply: **"Location map applied, check says true, pins show"**
(or describe any error).

---

## Things NOT to do

- ❌ Don't run any other SQL files "while you're in there".
- ❌ Don't turn off Row Level Security on `member_locations` — that is what
  keeps locations owner-only.
- ❌ Don't paste secret keys anywhere. This setup needs no keys.
- ❌ Don't run `supabase db push`. This one file in the SQL Editor is enough.
