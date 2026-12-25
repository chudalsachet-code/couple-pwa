const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load(path, globals = {}) {
  const context = vm.createContext(globals);
  vm.runInContext(fs.readFileSync(path, 'utf8'), context);
  return context;
}

test('recurring due dates advance weekly, fortnightly, monthly, quarterly and yearly', () => {
  const window = {};
  load('js/settle.js', { window });
  const { nextRecurring } = window.Settle;
  assert.equal(nextRecurring('2026-12-25', 'weekly'), '2027-01-01');
  assert.equal(nextRecurring('2026-12-25', 'fortnightly'), '2027-01-08');
  assert.equal(nextRecurring('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(nextRecurring('2027-01-31', 'quarterly', 31), '2027-04-30');
  assert.equal(nextRecurring('2028-02-29', 'yearly', 29), '2029-02-28');
});

test('due summary includes overdue bills, excludes paused/out-of-window bills and subtracts covered amounts', () => {
  const window = {};
  load('js/settle.js', { window });
  const summary = window.Settle.dueSummary([
    { id:'rent', amount:100, covered_amount:25, next_due:'2026-12-24', is_active:true },
    { id:'wifi', amount:50, covered_amount:5, next_due:'2027-01-10', is_active:true },
    { id:'paused', amount:80, covered_amount:0, next_due:'2026-12-26', is_active:false },
    { id:'later', amount:90, covered_amount:0, next_due:'2027-02-01', is_active:true }
  ], '2026-12-25', 30);
  assert.equal(summary.totalCents, 15000);
  assert.equal(summary.coveredCents, 3000);
  assert.equal(summary.neededCents, 12000);
  assert.equal(summary.progress, 20);
  assert.deepEqual(JSON.parse(JSON.stringify(summary.upcoming.map(x=>x.id))), ['rent','wifi']);
});

test('recurring payment queue overlay advances the due date and clears covered amount', async () => {
  const store = (() => {
    const map = new Map();
    return { all: async () => [...map.values()], put: async e => map.set(e.key, e), remove: async k => map.delete(k) };
  })();
  const window = {};
  load('js/offline-queue.js', { window });
  const queue = window.OfflineQueue.create(store);
  await queue.add({ owner:'user|house', kind:'recurring', op:'pay', id:'bill-1:2026-12-25', data:{ recurring_id:'bill-1', next_due:'2027-01-25' } });
  await queue.add({ owner:'user|house', kind:'recurring', op:'pay', id:'bill-1:2027-01-25', data:{ recurring_id:'bill-1', next_due:'2027-02-25' } });
  const rows = await queue.overlay('user|house','recurring',[{ id:'bill-1', next_due:'2026-12-25', covered_amount:20 }]);
  assert.equal(rows[0].next_due, '2027-02-25');
  assert.equal(rows[0].covered_amount, 0);
  assert.equal(rows[0].pending, true);
  assert.equal((await queue.list('user|house')).length, 2);
});

test('recurring payment path keeps the existing recurring-date unique charge guard', () => {
  const migration = fs.readFileSync('supabase/migrations/20261225060000_expense_settle_up_recurring.sql', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(migration, /unique index if not exists household_expenses_recurring_once[\s\S]*?\(recurring_id, spent_on\)/i);
  assert.match(db, /insertError\.code !== '23505'/);
  assert.match(db, /\.eq\('next_due', old_due\)/);
  assert.match(db, /data\.recurring_id = item\.id;\\s*const queued = await this\.sendOrQueue/);
  assert.doesNotMatch(db, /const queued = data\.recurring_id/);
});

test('dues migration extends the existing table without changing its RLS policies', () => {
  const up = fs.readFileSync('supabase/migrations/20261225140000_recurring_dues_target.sql', 'utf8');
  const down = fs.readFileSync('supabase/rollback/20261225140000_recurring_dues_target.down.sql', 'utf8');
  assert.match(up, /add column if not exists billing_cycle/);
  assert.match(up, /add column if not exists is_active/);
  assert.match(up, /add column if not exists covered_amount/);
  assert.doesNotMatch(up, /drop policy|create policy|disable row level security|grant .*anon/i);
  assert.match(down, /drop column if exists billing_cycle/);
  assert.doesNotMatch(down, /drop table|delete from|truncate/i);
});
