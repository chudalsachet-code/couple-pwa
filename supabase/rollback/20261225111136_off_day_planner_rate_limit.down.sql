-- BEST-EFFORT ROLLBACK for 20261225111136_off_day_planner_rate_limit.sql
-- Written 2026-12-26 from the migration source; NOT tested against production.
-- Run in reverse migration order: roll back 20261226055000 first (it replaced
-- private.consume_ai_proxy_intent_rate_limit). Dropping the table loses only
-- rate-limit counters. The AI proxy will error if it still calls this RPC,
-- so deploy a proxy that does not call it first, or expect AI failures.
drop function if exists public.consume_ai_proxy_intent_rate_limit(text, integer, integer);
drop function if exists private.consume_ai_proxy_intent_rate_limit(text, integer, integer);
drop table if exists private.ai_proxy_intent_rate_limits;
