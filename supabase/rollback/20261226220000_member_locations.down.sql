-- Rollback for 20261226220000_member_locations.sql
-- Removes the Family map table and every shared location in it.
drop table if exists public.member_locations;
