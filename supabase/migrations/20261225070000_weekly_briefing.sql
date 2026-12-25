-- Additive: opt-out and once-a-week log for the Sunday briefing, and its schedule.
create table if not exists public.weekly_briefing_optouts (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.weekly_briefing_optouts enable row level security;
drop policy if exists "People manage their own briefing opt-out" on public.weekly_briefing_optouts;
create policy "People manage their own briefing opt-out" on public.weekly_briefing_optouts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.weekly_briefing_optouts from anon;
grant select, insert, delete on public.weekly_briefing_optouts to authenticated;

-- Written only by the Edge Function (service role); no policies, so app users cannot read it.
create table if not exists public.weekly_briefing_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
alter table public.weekly_briefing_log enable row level security;
revoke all on public.weekly_briefing_log from anon, authenticated;

-- Hourly on Saturday and Sunday (UTC); the function sends only on local Sunday evening.
-- Needs two Vault secrets, created by hand so nothing secret is in the repository:
--   weekly_briefing_url  = https://<project-ref>.supabase.co/functions/v1/weekly-briefing
--   push_cron_secret     = the same value as the PUSH_CRON_SECRET Edge Function secret
-- Until both exist the job does nothing.
select cron.schedule(
  'couple-pwa-weekly-briefing',
  '5 * * * 6,0',
  $$
  select net.http_post(
    url := u.decrypted_secret,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-cron-secret', s.decrypted_secret),
    body := '{}'::jsonb
  )
  from vault.decrypted_secrets u, vault.decrypted_secrets s
  where u.name = 'weekly_briefing_url' and s.name = 'push_cron_secret'
  $$
);
