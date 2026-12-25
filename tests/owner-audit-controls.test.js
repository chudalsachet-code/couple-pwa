const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('owner activity log is metadata-only, owner-readable and backed by row triggers', () => {
  const sql = fs.readFileSync('supabase/migrations/20261225180000_owner_activity_and_deletion_controls.sql', 'utf8');
  assert.match(sql, /create table if not exists public\.app_activity_log/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /using \(public\.is_account_approver\(\)\)/i);
  assert.match(sql, /create or replace function public\.capture_app_activity/i);
  assert.match(sql, /after insert or update or delete/i);
  assert.doesNotMatch(sql, /to_jsonb\(new\).*details/i);
  assert.match(sql, /owner_activity_log\(p_limit integer/i);
});

test('owner deletion controls require exact confirmation and protect the last household/app owner', () => {
  const sql = fs.readFileSync('supabase/migrations/20261225180000_owner_activity_and_deletion_controls.sql', 'utf8');
  const edge = fs.readFileSync('supabase/functions/owner-delete-user/index.ts', 'utf8');
  assert.match(sql, /owner_delete_household\(p_household uuid, p_confirm_name text\)/i);
  assert.match(sql, /btrim\(coalesce\(p_confirm_name/i);
  assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(edge, /is_account_approver/);
  assert.match(edge, /last app owner cannot be deleted/i);
  assert.match(edge, /only owner of a household/i);
  assert.match(edge, /admin\.auth\.admin\.deleteUser/);
});

test('owner dashboard exposes activity and deletion controls without bundling privileged credentials', () => {
  const ui = fs.readFileSync('js/admin.js', 'utf8');
  const client = fs.readFileSync('js/db.js', 'utf8');
  assert.match(ui, /Activity log/);
  assert.match(ui, /data-delete-household/);
  assert.match(ui, /data-delete-user/);
  assert.match(ui, /owner_activity_log/);
  assert.match(ui, /owner-delete-user/);
  assert.doesNotMatch(client, /SUPABASE_SERVICE_ROLE_KEY|service_role/i);
});
