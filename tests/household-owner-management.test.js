'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261225114915_household_owner_member_management.sql'), 'utf8');
const rollback = fs.readFileSync(path.join(__dirname, '../supabase/rollback/20261225114915_household_owner_member_management.down.sql'), 'utf8');
const edge = fs.readFileSync(path.join(__dirname, '../supabase/functions/delete-account/index.ts'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '../js/household-admin.js'), 'utf8');

test('household removal is scoped to the caller household admin and cannot remove self or last admin', () => {
  assert.match(migration, /hm\.user_id=v_actor and hm\.role='admin'/);
  assert.match(migration, /hm\.household_id=v_household and hm\.user_id=p_target_user/);
  assert.match(migration, /p_target_user=v_actor/);
  assert.match(migration, /v_admin_count <= 1/);
  assert.match(migration, /household_audit_log/);
});

test('household ownership transfer promotes the target and demotes the actor', () => {
  assert.match(migration, /set role='member'.*role='admin'/s);
  assert.match(migration, /set role='admin' where household_id=v_household and user_id=p_target_user/);
});

test('household member UI does not invoke global account deletion', () => {
  assert.doesNotMatch(ui, /delete-account|deleteUser|delete_my_account/);
  assert.match(ui, /household_remove_member/);
  assert.match(ui, /household_transfer_admin/);
});

test('delete-account Edge Function only calls self-deletion with caller JWT and anon key', () => {
  assert.match(edge, /SUPABASE_ANON_KEY/);
  assert.match(edge, /Authorization: authorization/);
  assert.match(edge, /rpc\("delete_my_account"/);
  assert.doesNotMatch(edge, /SUPABASE_SERVICE_ROLE_KEY|deleteUser\(/);
  assert.doesNotMatch(edge, /target_user|p_user_id/);
});

test('rollback reverses only the owner-management objects introduced by its migration', () => {
  for (const name of ['household_remove_member','household_transfer_admin','is_current_household_admin','household_audit_log']) assert.match(rollback, new RegExp(name));
});
