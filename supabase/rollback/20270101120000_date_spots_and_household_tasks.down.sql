-- Rollback for 20270101120000_date_spots_and_household_tasks.sql
-- Drops only the two tables that migration created.
drop table if exists public.household_tasks;
drop table if exists public.date_spots;
