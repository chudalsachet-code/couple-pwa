# Food & calories — optional Supabase step

The Food tracker works already (entries stay on your phone). This step
only prepares sync across phones later. Nothing breaks if you skip it.

1. Open Supabase → your project → **SQL Editor**.
2. Open `supabase/migrations/20261227190000_food_log.sql` in GitHub,
   copy the whole file, paste it into the SQL Editor.
3. Tap **Run**. Success looks like: **Success. No rows returned**.
4. If you see a red error, stop and screenshot it — do not re-run.

Do **not** run `supabase db push`.
