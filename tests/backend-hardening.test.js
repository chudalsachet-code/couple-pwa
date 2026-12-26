'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const exists = file => fs.existsSync(path.join(__dirname, '..', file));

test('AI quota RPCs ignore caller-supplied limit and window', () => {
  const sql = read('supabase/migrations/20261226050000_harden_ai_rate_limits.sql');
  assert.match(sql, /v_limit constant integer := 15/);
  assert.match(sql, /v_window_seconds constant integer := 60/);
  assert.match(sql, /when 'off-day-planner' then/);
  assert.match(sql, /raise exception 'Invalid intent'/);
  // Signatures preserved so the deployed proxy keeps working.
  assert.match(sql, /public\.consume_ai_proxy_rate_limit\(\s*p_limit integer default 15,\s*p_window_seconds integer default 60\s*\)/);
  assert.match(sql, /public\.consume_ai_proxy_intent_rate_limit\(\s*p_intent text,\s*p_limit integer default 6,\s*p_window_seconds integer default 3600\s*\)/);
  assert.doesNotMatch(sql, /make_interval\(secs => p_window_seconds\)/);
  assert.ok(exists('supabase/rollback/20261226050000_harden_ai_rate_limits.down.sql'));
});

test('push claims respect exponential backoff', () => {
  const sql = read('supabase/migrations/20261226060000_push_retry_backoff.sql');
  assert.match(sql, /alter table public\.reminder_push_deliveries\s+add column if not exists next_attempt_at/);
  assert.match(sql, /alter table public\.household_chat_push_deliveries\s+add column if not exists next_attempt_at/);
  assert.equal((sql.match(/d\.next_attempt_at is null or d\.next_attempt_at <= now\(\)/g) || []).length, 2);
  assert.equal((sql.match(/least\(power\(2, d\.attempts \+ 1\)::integer, 30\)/g) || []).length, 2);
  const rollback = read('supabase/rollback/20261226060000_push_retry_backoff.down.sql');
  assert.match(rollback, /drop column if exists next_attempt_at/);
});

test('every new migration has a matching rollback', () => {
  for (const version of ['20261226050000_harden_ai_rate_limits', '20261226060000_push_retry_backoff']) {
    assert.ok(exists(`supabase/migrations/${version}.sql`), version);
    assert.ok(exists(`supabase/rollback/${version}.down.sql`), version);
  }
});

test('config.toml pins verify_jwt per function without secrets', () => {
  const config = read('supabase/config.toml');
  assert.match(config, /\[functions\.weekly-briefing\]\s*\nverify_jwt = false/);
  for (const fn of ['gemini-proxy', 'send-reminder-push', 'delete-account', 'owner-delete-user']) {
    assert.match(config, new RegExp(`\\[functions\\.${fn}\\]\\s*\\nverify_jwt = true`), fn);
  }
  assert.doesNotMatch(config, /service_role|api_key|secret\s*=/i);
});

test('gemini proxy fails closed and allow-lists upstream config', () => {
  const source = read('supabase/functions/gemini-proxy/index.ts');
  assert.match(source, /approval\.status !== "approved"/);
  assert.match(source, /household_members/);
  assert.match(source, /account_access_allowed/);
  assert.match(source, /accessAllowed !== true/);
  assert.match(source, /maxOutputTokens: \[1, 8192\]/);
  assert.match(source, /functionDeclarations/);
  assert.doesNotMatch(source, /tools: body\.tools,\s*\n\s*toolConfig: body\.toolConfig,\s*\n\s*generationConfig: body\.generationConfig/);
});

test('weekly briefing retries when nothing was delivered and bounds its reads', () => {
  const source = read('supabase/functions/weekly-briefing/index.ts');
  assert.match(source, /claim\.error\.code !== "23505"/);
  assert.match(source, /sentToUser === 0/);
  assert.match(source, /weekly_briefing_log"\)\.delete\(\)/);
  assert.match(source, /\.lte\("shift_date", weekEnd\)/);
  assert.match(source, /\.range\(from, from \+ 999\)/);
});

test('reminder push reports partial failure and stamps backoff', () => {
  const source = read('supabase/functions/send-reminder-push/index.ts');
  assert.match(source, /success: !partial/);
  assert.match(source, /chatClaim\.error \? 500 : partial \? 207 : 200/);
  assert.equal((source.match(/next_attempt_at: new Date/g) || []).length, 2);
});

test('owner delete checks the audit insert', () => {
  const source = read('supabase/functions/owner-delete-user/index.ts');
  assert.match(source, /const \{ error: auditError \} = await admin\.from\("app_activity_log"\)\.insert/);
  assert.match(source, /auditRecorded: false/);
});

test('Supabase TODO checklist covers order, verification and warnings', () => {
  const doc = read('docs/SUPABASE_TODO.md');
  for (const needle of [
    '20261226010000', '20261226020000', '20261226050000', '20261226060000',
    'dynamic-processor', 'weekly-briefing', 'migration repair',
    'supabase db dump', 'Do NOT run a bulk'
  ]) assert.ok(doc.includes(needle), needle);
});
