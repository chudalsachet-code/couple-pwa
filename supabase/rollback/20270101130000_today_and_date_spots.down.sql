-- Rollback for 20270101130000_today_and_date_spots.sql
drop function if exists public.get_today_dashboard(uuid, date);
drop table if exists public.household_date_spots;
drop table if exists public.household_monitors;
drop table if exists public.household_chores;
