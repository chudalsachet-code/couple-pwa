-- Rollback: remove member_income (app falls back to on-device income).
drop table if exists public.member_income;
