# Supabase TODO — what you need to do in Supabase

Muse is **not connected** to your Supabase project, so database migrations and
Edge Function deploys have to be done by you. Everything below is already
prepared in this repo. Work through it **in order**, one item at a time, and
tick each verification before moving on. Anything already applied: skip it.

> **Do NOT run a bulk `supabase db push`, migration replay, or database reset.**
> The audit found migration-history drift (schema objects exist in production
> without recorded migrations), so applying everything at once could fail
> halfway or re-run old changes. One migration at a time, as below.

## 0. Before you start (5 minutes)

1. Open your project in the [Supabase dashboard](https://supabase.com/dashboard).
2. **Check what is already applied.** Either:
   - Dashboard → **Database → Migrations**, or
   - with the [Supabase CLI](https://supabase.com/docs/guides/cli):
     ```bash
     supabase link --project-ref <your-project-ref>
     supabase migration list --linked
     ```
     (Project ref: dashboard → Project Settings → General.)
3. If the list shows **many old migrations** as pending (not just the ones
   named below), **stop and send Muse the list** before applying anything.
   That is the drift the audit warned about, and we will reconcile it first.
4. Note your current Edge Function versions: dashboard → **Edge Functions**.
   You should see `dynamic-processor`, `send-reminder-push`,
   `weekly-briefing`, `delete-account`, `owner-delete-user`.

### How to apply one migration (used in steps 1–5)

1. Dashboard → **SQL Editor** → New query.
2. Paste the **entire contents** of the migration file and click **Run**.
   It should finish with "Success. No rows returned" (or similar).
3. Record it as applied so history stays truthful (CLI):
   ```bash
   supabase migration repair --linked --status applied <version>
   ```
   Only run this **after** the SQL succeeded. `<version>` is the number at
   the start of the filename, e.g. `20261226010000`.
4. Run the verification query given for that step in the SQL Editor.

If a migration errors: stop, copy the exact error to Muse, and do not run
the repair command or continue to the next step.

## 1. PR #93 — household admin-transfer security fix

Skip if `20261226010000` is already applied.

- Apply `supabase/migrations/20261226010000_harden_household_transfer_authorization.sql`
- Verify:
  ```sql
  select pg_get_functiondef(oid) like '%account_access_allowed%'
  from pg_proc where proname = 'household_transfer_admin';
  ```
  Then dashboard → **Advisors** → run the Security Advisor and note the
  warnings. In the app, transfer household ownership to the other person and
  back (or just confirm the household settings screen loads normally).

**Why first:** until this is live, a narrow race in admin transfer remains in
production even though the fix is merged.

## 2. PR #94 — finance indexes

Skip if `20261226020000` is already applied.

- Apply `supabase/migrations/20261226020000_index_finance_foreign_keys.sql`
- Verify:
  ```sql
  select indexname from pg_indexes
  where schemaname = 'public'
    and indexname in ('household_expense_categories_created_by_idx',
                      'recurring_expenses_owner_id_idx');
  ```
  Both rows should come back. Open Expenses in the app and
  confirm it loads.

## 3. PR #96 / #97 migrations, if not already applied

PR #96's description says its migrations were already applied — confirm, and
skip anything already done. Check these two in particular, in this order:

- `supabase/migrations/20261226030000_owner_delete_household_with_records.sql`
- `supabase/migrations/20261226040000_recurring_bill_amount_type.sql`
  (the app writes this column, so recurring bills need it)

Verify:
```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'recurring_expenses'
  and column_name = 'amount_type';
```
Then open Expenses → recurring bills in the app.

## 4. NEW — AI rate-limit hardening

- Apply `supabase/migrations/20261226050000_harden_ai_rate_limits.sql`
- Verify:
  ```sql
  select pg_get_functiondef(oid) like '%v_limit constant%'
  from pg_proc where proname = 'consume_ai_proxy_rate_limit'
    and pronamespace = 'private'::regnamespace;
  ```
  Should return `true`. Then ask the AI assistant something in the app, and
  try the off-day planner once — both should work as before.

**What it does:** the 15-requests/minute and 6-plans/hour limits become
server policy. Signed-in users can no longer reset their own quota by calling
the RPC directly with a tiny window. The deployed AI function needs no change
for this step (same function signatures).

## 5. NEW — push retry backoff

- Apply `supabase/migrations/20261226060000_push_retry_backoff.sql`
- Verify:
  ```sql
  select table_name, column_name from information_schema.columns
  where table_schema = 'public' and column_name = 'next_attempt_at';
  ```
  Should list `reminder_push_deliveries` and `household_chat_push_deliveries`.

**What it does:** failed reminder/chat pushes retry after 2, 4, 8, 16, then
30 minutes instead of burning all 5 attempts in ~5 minutes during an outage.
Apply this **before** deploying the updated `send-reminder-push` in step 6.

## 6. Deploy the updated Edge Functions

Deploy **after** steps 4–5. Keep each function's JWT setting exactly as
listed (also recorded in `supabase/config.toml`):

| Function | Source in repo | JWT verification | Notes |
|---|---|---|---|
| `send-reminder-push` | `supabase/functions/send-reminder-push/` | **On** | PR #91 pinned version + partial-failure reporting + backoff. Cron sends Authorization + `x-push-cron-secret`. |
| `weekly-briefing` | `supabase/functions/weekly-briefing/` (3 files) | **Off** | PR #91 pinned version + retry-if-nothing-delivered. Cron sends only `x-push-cron-secret`; turning JWT on breaks it. |
| `dynamic-processor` | `supabase/functions/gemini-proxy/` (2 files) | **On** | ⚠️ Deployed slug is `dynamic-processor`, **not** `gemini-proxy`. Do not create a new `gemini-proxy` function — the app calls `dynamic-processor`. Update the existing function's code, keeping its `validate.mjs` file. |
| `owner-delete-user` | `supabase/functions/owner-delete-user/` | **On** | Now reports if the audit-log write fails after a deletion. |
| `delete-account` | unchanged | **On** | No need to redeploy. |

**Easiest reliable route — CLI** (from the repo root, after `supabase link`):

```bash
supabase functions deploy send-reminder-push --project-ref <your-project-ref>
supabase functions deploy weekly-briefing --no-verify-jwt --project-ref <your-project-ref>
supabase functions deploy owner-delete-user --project-ref <your-project-ref>
```

For `dynamic-processor`, use the dashboard instead: **Edge Functions →
dynamic-processor → Edit code**, replace `index.ts` with
`supabase/functions/gemini-proxy/index.ts` from this repo, confirm
`validate.mjs` is still present and unchanged, keep **Verify JWT on**, deploy.

**Verify after deploying:**

1. Set a reminder 2 minutes ahead in the app → the push should arrive.
2. Send a household chat message → the other phone should get a push.
3. Ask the AI assistant a question → normal reply. (If you get "AI service is
   temporarily unavailable", step 4's migration or the
   `account_access_allowed` function is missing — tell Muse.)
4. Dashboard → **Edge Functions → send-reminder-push → Logs**: runs should
   show `success: true`. A `partial: true` / HTTP 207 or 500 means some
   deliveries failed — that is the new honest reporting working; check the
   error in the response.
5. Weekly briefing only sends Sunday from 6pm local time; just confirm the
   function deployed with JWT **off** and no errors in its logs after Sunday.

Also confirm these **secrets exist** (names only — never paste values into
chat or the repo): dashboard → Edge Functions → Secrets should include
`GEMINI_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
`PUSH_CRON_SECRET`. (`SUPABASE_URL`, `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` are provided automatically.)

And confirm the cron jobs still exist:
```sql
select jobname, schedule, active from cron.job;
```
Expect the every-minute reminder job and the weekend weekly-briefing job.

## 7. Decisions only you can make

- **Leaked-password protection** is not available on the Free plan
  (dashboard → Authentication → Policies, on Pro). Either upgrade, or accept
  the risk and compensate: strong passwords, and enable **MFA for your owner
  account** (Authentication → Multi-Factor).
- **Backups:** on the Free plan there is no point-in-time recovery. Either
  upgrade, or export regularly (step 8) and keep the files somewhere safe.
  Test restoring once into a throwaway project so you know it works.

## 8. Send Muse a schema baseline (unlocks the next round)

The repo has no migration that creates the core tables, so Muse cannot
rebuild or fully audit the database from source. Export the schema (no data,
no secrets) and share the file:

```bash
supabase link --project-ref <your-project-ref>
supabase db dump --linked --schema public -f couple-pwa-baseline.sql
supabase migration list --linked
```

Send Muse `couple-pwa-baseline.sql` plus the migration-list output. Muse
will turn it into a reviewed, forward-only baseline migration and reconcile
the drift — do not apply the dump anywhere yourself.

## 9. Tell Muse what you did

Reply with which steps you applied/deployed (or "all done"), any errors, and
the Security Advisor warnings. Muse will update
`docs/PRODUCTION_RELEASES.md` so merged-vs-live stays truthful.

## What NOT to do

- ❌ No bulk `supabase db push`, replay, or reset (see top of this file).
- ❌ Don't turn JWT verification **on** for `weekly-briefing`, or **off** for
  the others.
- ❌ Don't create a new `gemini-proxy` function; update `dynamic-processor`.
- ❌ Don't paste secret values into chat, GitHub, or this repo.
- ❌ Don't run rollback (`.down.sql`) files unless Muse asks you to — they
  are there for emergencies, in reverse order, one at a time.
