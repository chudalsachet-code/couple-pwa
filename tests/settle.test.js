const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
vm.runInContext(fs.readFileSync('js/settle.js', 'utf8'), vm.createContext({ window }));
const { balances, transfers, nextMonthly } = window.Settle;
const members = ['a', 'b', 'c'].map(id => ({ user_id: id, display_name: id.toUpperCase() }));
const plain = v => JSON.parse(JSON.stringify(v));

test('shares add up to the exact amount and net to zero', () => {
  const total = balances([{ amount: 10, paid_by: 'A', split_between: ['c', 'a', 'b'] }], members);
  assert.strictEqual([...total.values()].reduce((s, c) => s + c, 0), 0);
  assert.deepStrictEqual(plain(transfers(total)), [{ from: 'b', to: 'a', cents: 333 }, { from: 'c', to: 'a', cents: 333 }]);
});

test('a settlement entry clears the debt, and unshared expenses are ignored', () => {
  const rows = [
    { amount: 50, paid_by: 'A', split_between: ['a', 'b'] },
    { amount: 999, paid_by: 'A', split_between: null },
    { amount: 25, paid_by: 'b', split_between: ['a'], is_settlement: true }
  ];
  assert.deepStrictEqual(plain(transfers(balances(rows, members))), []);
});

test('monthly dates keep the day and clamp short months', () => {
  assert.strictEqual(nextMonthly('2027-01-31', 31), '2027-02-28');
  assert.strictEqual(nextMonthly('2027-02-28', 31), '2027-03-31');
  assert.strictEqual(nextMonthly('2026-12-15', 15), '2027-01-15');
});

test('the migration is additive and has a rollback that keeps data', () => {
  const up = fs.readFileSync('supabase/migrations/20261225060000_expense_settle_up_recurring.sql', 'utf8');
  const down = fs.readFileSync('supabase/rollback/20261225060000_expense_settle_up_recurring.down.sql', 'utf8');
  for (const sql of [up, down]) assert.doesNotMatch(sql, /drop\s+(table|column)|truncate|delete\s+from/i);
  assert.match(up, /enable row level security/);
});
