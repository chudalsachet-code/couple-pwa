const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function loadSettle() {
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(read('js/settle.js'), sandbox);
  return sandbox.window.Settle;
}

test('installments: plan math, smaller last payment, completion', () => {
  const S = loadSettle();
  const plan = { kind: 'installment', amount: 50, total_amount: 230, payments_made: 4, next_due: '2026-12-27', billing_cycle: 'fortnightly' };
  const info = S.installmentInfo(plan, '2026-12-27');
  assert.equal(info.paymentsTotal, 5);
  assert.equal(info.remainingCents, 3000);
  assert.equal(info.nextAmountCents, 3000); // last payment shrinks
  assert.equal(info.relative, 'Today');
  assert.equal(info.finishDate, '2026-12-27');
  assert.equal(S.isInstallment(plan), true);
  const done = S.installmentInfo({ ...plan, payments_made: 5 }, '2026-12-27');
  assert.equal(done.complete, true);
  assert.equal(done.nextAmountCents, 0);
  assert.equal(S.installmentInfo({ amount: 50 }, '2026-12-27'), null);
});

test('installments: daily/weekly/fortnightly/monthly advance + month-end clamp', () => {
  const S = loadSettle();
  assert.equal(S.advanceRecurring('2026-12-27', 'daily', 3), '2026-12-30');
  assert.equal(S.advanceRecurring('2026-12-27', 'weekly', 2), '2027-01-10');
  assert.equal(S.advanceRecurring('2026-12-27', 'fortnightly', 2), '2027-01-24');
  assert.equal(S.advanceRecurring('2026-01-31', 'monthly', 1, 31), '2026-02-28');
  assert.equal(S.advanceRecurring('2026-01-31', 'monthly', 2, 31), '2026-03-31');
  assert.equal(S.advanceRecurring('2024-01-31', 'monthly', 1, 31), '2024-02-29'); // leap
  const info = S.installmentInfo({ kind: 'installment', amount: 100, total_amount: 400, payments_made: 0, next_due: '2026-01-31', billing_cycle: 'monthly', day_of_month: 31 }, '2026-01-01');
  assert.equal(info.finishDate, '2026-04-30');
});

test('installments: overdue / tomorrow / in-N-days relative labels', () => {
  const S = loadSettle();
  const base = { kind: 'installment', amount: 25, total_amount: 100, payments_made: 0, billing_cycle: 'weekly' };
  assert.equal(S.installmentInfo({ ...base, next_due: '2026-12-24' }, '2026-12-27').relative, 'Overdue 3 days');
  assert.equal(S.installmentInfo({ ...base, next_due: '2026-12-26' }, '2026-12-27').relative, 'Overdue 1 day');
  assert.equal(S.installmentInfo({ ...base, next_due: '2026-12-28' }, '2026-12-27').relative, 'Tomorrow');
  assert.equal(S.installmentInfo({ ...base, next_due: '2027-01-05' }, '2026-12-27').relative, 'In 9 days');
});

test('installments: due summary uses next payment amount, skips finished plans', () => {
  const S = loadSettle();
  const items = [
    { kind: 'installment', amount: 50, total_amount: 230, payments_made: 4, next_due: '2026-12-28', billing_cycle: 'weekly', is_active: true },
    { kind: 'installment', amount: 50, total_amount: 100, payments_made: 2, next_due: '2026-12-28', billing_cycle: 'weekly', is_active: true },
    { amount: 80, next_due: '2026-12-29', billing_cycle: 'monthly', is_active: true }
  ];
  const summary = S.dueSummary(items, '2026-12-27', 30);
  assert.equal(summary.upcoming.length, 2);
  assert.equal(summary.totalCents, 3000 + 8000);
});

test('installments: form, dashboard, db fallback, migration wired', () => {
  const expenses = read('js/expenses.js');
  assert.match(expenses, /id="expense-kind-installment"/);
  assert.match(expenses, /id="expense-total-amount"/);
  assert.match(expenses, /id="expense-payments-made"/);
  assert.match(expenses, /<h3>Installments<\/h3>/);
  assert.match(expenses, /Next installment/);
  assert.match(expenses, /Mark paid/);
  const db = read('js/db.js');
  assert.match(db, /encodeInst/);
  assert.match(db, /decodeInst/);
  assert.match(db, /stripInstCols/);
  assert.match(db, /payments_made: info\.paymentsMade \+ 1/);
  const migration = read('supabase/migrations/20261227090000_installment_plans.sql');
  assert.match(migration, /add column if not exists kind/);
  assert.match(migration, /total_amount/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'supabase/rollback/20261227090000_installment_plans.down.sql')));
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'docs/APPLY_INSTALLMENTS.md')));
  assert.match(read('sw.js'), /couple-pwa-v121/);
});

test('audit fixes: weather chip, BS cell height, glass hero, popover, legend, September', () => {
  const css = read('themes.css');
  assert.match(css, /\.wx-days button\.is-on small/);
  assert.match(css, /cal-grid:has\(\.bs-shadow\) \{ grid-auto-rows:62px/);
  assert.match(css, /\[data-palette="glass"\] \.hm-hero::before/);
  assert.match(css, /\.roster-date-popover \{ box-sizing:border-box; width:min\(340px/);
  assert.match(css, /max-width:400px/);
  const roster = read('js/roster.js');
  assert.match(roster, /monthLegend/);
  assert.match(roster, /legend-more/);
  assert.match(roster, /visualViewport/);
});
