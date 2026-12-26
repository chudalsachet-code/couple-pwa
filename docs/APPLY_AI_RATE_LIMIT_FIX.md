# Apply the AI rate-limit fix in Supabase (beginner guide)

**What this does, in plain words:** your app limits AI use to 15 requests
per minute and 6 off-day plans per hour, so one person can't run up your
Gemini bill. Right now a signed-in user could reset their own limit early
by calling the database function directly. This fix makes the database
ignore whatever limit the caller asks for and always use 15/minute and
6/hour. Nothing else changes, no user data is touched, and the app keeps
working exactly as before.

**Time needed:** about 5 minutes. **You need:** your Supabase login.

---

## Step 1 — Open the SQL Editor

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your project (the one the app uses — `couple-roster`).
3. In the left sidebar, click **SQL Editor**.
4. Click **New query** (top area). You should see a big empty text box.

## Step 2 — Paste the fix and run it

1. Open this file in GitHub:
   `supabase/migrations/20261226055000_harden_ai_rate_limits.sql`
   (in the couple-pwa repo, `main` branch).
2. Click the **copy** button on GitHub (top-right of the file view,
   looks like two overlapping squares) — this copies the whole file.
   If you can't find it: click inside the file, select all
   (Ctrl+A / Cmd+A), copy (Ctrl+C / Cmd+C).
3. Back in the Supabase SQL Editor, click in the empty box and paste
   (Ctrl+V / Cmd+V).
4. Click the green **Run** button (bottom-right of the editor),
   or press Ctrl+Enter / Cmd+Enter.

**What success looks like:** a message like
"Success. No rows returned" under the editor. That means it worked.

**If you see a red error instead:** stop here. Do not run anything else.
Take a screenshot of the error (or copy its text) and send it to Muse.
Nothing is broken by a failed run — the database ignores a failed script.

## Step 3 — Check it worked (30 seconds)

1. In the SQL Editor, click **New query** again.
2. Paste this small check and click **Run**:

```sql
select
  pg_get_functiondef(oid) like '%v_limit constant%' as hardened
from pg_proc
where proname = 'consume_ai_proxy_rate_limit'
  and pronamespace = 'private'::regnamespace;
```

3. You should see one row with **hardened = true**. If it says `false`,
   the fix did not apply — tell Muse.

## Step 4 — Test the app

1. Open the app on your phone, sign in.
2. Ask the AI assistant one question (e.g. "what's on this week?").
   A normal reply means everything works.
3. If the AI says "temporarily unavailable", tell Muse — don't try
   to fix it yourself.

## Step 5 — Tell Muse

Reply in chat: **"AI rate-limit fix applied, check says true, AI works"**
(or describe any error). Muse will update the production records so
everyone knows this is live.

That's it — you're done. You do **not** need to deploy any Edge Function
for this fix, and you do **not** need the Supabase CLI.

---

## Things NOT to do

- ❌ Don't run any other SQL files "while you're in there".
- ❌ Don't run `supabase db push` anywhere.
- ❌ Don't run the rollback file
  (`supabase/rollback/20261226055000_harden_ai_rate_limits.down.sql`)
  unless Muse asks you to — it undoes this fix.
- ❌ Don't paste secret keys into chat or GitHub. This guide never
  needs any secret.

## Optional, only if you already use the Supabase CLI

This records the migration in Supabase's history list. Skip it if you
don't use the CLI — telling Muse (Step 5) is enough for now:

```bash
supabase migration repair --linked --status applied 20261226055000
```
