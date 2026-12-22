-- Live sync: the app subscribes to these tables but they were not in the realtime publication.
-- Additive only; row level security still controls who receives each change.
do $$
declare t text;
begin
  foreach t in array array['shifts','household_expenses','shift_history','app_settings','reminders'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
