'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const MIGRATION = 'supabase/migrations/20261226055000_harden_ai_rate_limits.sql';
const ROLLBACK = 'supabase/rollback/20261226055000_harden_ai_rate_limits.down.sql';

test('AI rate-limit migration hard-codes limits and ignores caller parameters', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /v_limit constant integer := 15/);
  assert.match(sql, /v_window_seconds constant integer := 60/);
  assert.match(sql, /v_limit constant integer := 6/);
  assert.match(sql, /v_window_seconds constant integer := 3600/);
  // Caller parameters must not drive the window maths any more.
  assert.doesNotMatch(sql, /make_interval\(secs => p_window_seconds\)/);
  assert.doesNotMatch(sql, /least\(existing\.request_count \+ 1, p_limit/);
});

test('AI intent rate limit only accepts the off-day-planner intent', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /p_intent is distinct from 'off-day-planner'/);
});

test('AI rate-limit migration keeps signatures and grants for the deployed proxy', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /private\.consume_ai_proxy_rate_limit\(\s*p_limit integer,\s*p_window_seconds integer\s*\)/);
  assert.match(sql, /private\.consume_ai_proxy_intent_rate_limit\(/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /grant execute on function private\.consume_ai_proxy_rate_limit\(integer, integer\) to authenticated/);
  assert.match(sql, /revoke all on function private\.consume_ai_proxy_rate_limit\(integer, integer\) from public, anon/);
});

test('AI rate-limit rollback exists and restores previous definitions', () => {
  const sql = read(ROLLBACK);
  assert.match(sql, /create or replace function private\.consume_ai_proxy_rate_limit/);
  assert.match(sql, /create or replace function private\.consume_ai_proxy_intent_rate_limit/);
  assert.match(sql, /make_interval\(secs => p_window_seconds\)/);
});

test('beginner guide for applying the fix exists', () => {
  const guide = read('docs/APPLY_AI_RATE_LIMIT_FIX.md');
  assert.match(guide, /SQL Editor/);
  assert.match(guide, /20261226055000_harden_ai_rate_limits\.sql/);
  assert.match(guide, /hardened = true/);
});
