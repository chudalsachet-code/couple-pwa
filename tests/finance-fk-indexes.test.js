'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261226020000_index_finance_foreign_keys.sql'), 'utf8');
const rollback = fs.readFileSync(path.join(__dirname, '../supabase/rollback/20261226020000_index_finance_foreign_keys.down.sql'), 'utf8');

test('finance foreign-key indexes cover the two live advisor findings', () => {
  assert.match(migration, /household_expense_categories_created_by_idx[\s\S]*?on public\.household_expense_categories \(created_by\)/i);
  assert.match(migration, /recurring_expenses_owner_id_idx[\s\S]*?on public\.recurring_expenses \(owner_id\)/i);
});

test('finance foreign-key index rollback removes only indexes introduced here', () => {
  assert.match(rollback, /drop index if exists public\.household_expense_categories_created_by_idx/i);
  assert.match(rollback, /drop index if exists public\.recurring_expenses_owner_id_idx/i);
  assert.doesNotMatch(rollback, /drop table|delete from|truncate/i);
});
