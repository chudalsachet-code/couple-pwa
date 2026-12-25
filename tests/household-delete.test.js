const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const name = '20261226030000_owner_delete_household_with_records';
const up = fs.readFileSync(`supabase/migrations/${name}.sql`, 'utf8');
const down = fs.readFileSync(`supabase/rollback/${name}.down.sql`, 'utf8');

test('household deletion clears every non-cascading reference before the household', () => {
  const household = up.indexOf('delete from public.households');
  for (const table of ['household_loan_repayments', 'household_loans', 'household_expenses', 'shift_history', 'shifts', 'shopping_items', 'app_settings']) {
    const at = up.indexOf(`delete from public.${table} where household_id=p_household`);
    assert.ok(at > 0 && at < household, table);
  }
});

test('household deletion keeps its owner check, confirmation, grants and rollback', () => {
  for (const sql of [up, down]) {
    assert.match(sql, /is_account_approver\(\)/);
    assert.match(sql, /confirmation does not match/);
    assert.match(sql, /revoke all on function public\.owner_delete_household\(uuid,text\) from public, anon/);
  }
  assert.doesNotMatch(down, /delete from public\.household_expenses/);
  assert.doesNotMatch(up, /alter table|drop policy|disable/i);
});
