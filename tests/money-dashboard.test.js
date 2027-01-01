const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
global.window = {};
eval(fs.readFileSync('js/money.js', 'utf8'));
const Money = global.window.Money;
const members = [{ user_id: 'a', display_name: 'Asha' }, { user_id: 'b', display_name: 'Ben' }];

test('fortnight blocks run from the pay-day anchor', () => {
  assert.deepEqual(Money.periodRange('fortnight', '2026-12-27', '2026-12-18'),
    { start: '2026-12-18', end: '2026-12-31', prevStart: '2026-12-04', prevEnd: '2026-12-17' });
  // Anchor in the future still lands on the right block.
  assert.equal(Money.periodRange('fortnight', '2026-12-27', '2027-01-01').start, '2026-12-18');
  assert.equal(Money.periodRange('fortnight', '2026-12-18', '2026-12-18').start, '2026-12-18');
});

test('month and year boundaries, previous period', () => {
  assert.deepEqual(Money.periodRange('month', '2026-02-10'),
    { start: '2026-02-01', end: '2026-02-28', prevStart: '2026-01-01', prevEnd: '2026-01-31' });
  assert.deepEqual(Money.periodRange('year', '2026-12-27'),
    { start: '2026-01-01', end: '2026-12-31', prevStart: '2025-01-01', prevEnd: '2025-12-31' });
});

test('week blocks run 7 days from the pay-day anchor', () => {
  assert.deepEqual(Money.periodRange('week', '2026-12-27', '2026-12-18'),
    { start: '2026-12-25', end: '2026-12-31', prevStart: '2026-12-18', prevEnd: '2026-12-24' });
  assert.equal(Money.periodRange('week', '2026-12-27', '2027-01-01').start, '2026-12-25');
});

test('income scales: week /2, fortnight x1, month 26/12, year x26', () => {
  assert.equal(Money.incomeCents(200000, 'week'), 100000);
  assert.equal(Money.incomeCents(200000, 'fortnight'), 200000);
  assert.equal(Money.incomeCents(200000, 'month'), 433333);
  assert.equal(Money.incomeCents(200000, 'year'), 5200000);
});

test('summarize: saved, rate, categories, kinds, shares, delta', () => {
  const rows = [
    { amount: 100, category: 'Groceries', spent_on: '2026-12-20', paid_by_id: 'a', split_between: ['a', 'b'] },
    { amount: 50, category: 'Rent', spent_on: '2026-12-21', paid_by_id: 'a', recurring_id: 'r1' },
    { amount: 30, category: 'Groceries', spent_on: '2026-12-22', paid_by_id: 'b' },
    { amount: 999, category: 'Future', spent_on: '2026-12-30', paid_by_id: 'a' }, // after today: excluded
    { amount: 40, category: 'Groceries', spent_on: '2026-12-10', paid_by_id: 'a' } // previous fortnight
  ];
  const out = Money.summarize({ rows, members, period: 'fortnight', today: '2026-12-27', anchor: '2026-12-18',
    incomes: [{ user_id: 'a', amount: 2000 }, { user_id: 'b', amount: 1000 }],
    kindOf: r => r.recurring_id ? 'regular' : 'everyday' });
  assert.equal(out.incomeCents, 300000);
  assert.equal(out.spentCents, 18000);
  assert.equal(out.savedCents, 282000);
  assert.equal(out.rate, 94);
  assert.equal(out.prevSpentCents, 4000);
  assert.equal(out.spentDeltaCents, 14000);
  assert.deepEqual(out.categories.map(c => [c.name, c.cents, c.pct]),
    [['Groceries', 13000, 72], ['Rent', 5000, 28]]);
  assert.deepEqual(out.byKind, { regular: 5000, everyday: 13000, installment: 0 });
  // Asha: half the shared groceries + all the rent. Ben: half + his own.
  assert.equal(out.people[0].spentCents, 10000);
  assert.equal(out.people[1].spentCents, 8000);
  assert.equal(out.people[0].savedCents, 190000);
  assert.equal(out.daysElapsed, 10);
  assert.equal(out.totalDays, 14);
});

test('overspending gives negative savings and rate', () => {
  const out = Money.summarize({ members, period: 'month', today: '2026-12-27',
    incomes: [{ user_id: 'a', amount: 500 }],
    rows: [{ amount: 2000, category: 'Rent', spent_on: '2026-12-01', paid_by_id: 'a' }] });
  assert.ok(out.savedCents < 0);
  assert.ok(out.rate < 0);
  assert.equal(out.spentPct, 100);
});

test('no income yet: hasIncome false, rate null', () => {
  const out = Money.summarize({ members, period: 'fortnight', today: '2026-12-27', incomes: [], rows: [] });
  assert.equal(out.hasIncome, false);
  assert.equal(out.rate, null);
});

test('wiring: dashboard, storage fallback, migration, SW v209', () => {
  const exp = fs.readFileSync('js/expenses.js', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(exp, /Money in, money out/);
  assert.match(exp, /Add your fortnightly income/);
  assert.match(exp, /data-money-period/);
  assert.match(exp, /\['week','Weekly'\],\['fortnight','Fortnightly'\],\['month','Monthly'\]/);
  assert.doesNotMatch(exp, /\['year','Year'\]/);
  assert.match(exp, /This year/);
  assert.match(exp, /couple_pwa_money_view/);
  assert.match(exp, /id="money-show"/);
  assert.match(exp, /id="money-hide"/);
  assert.match(exp, /Income \/ fortnight/);
  assert.match(exp, /dueTile\('Due in 7 days', dash\.due7, 'left'\)/);
  assert.match(exp, /dueTile\('Due in 30 days', dash\.due30, 'right'\)/);
  const css = fs.readFileSync('themes.css', 'utf8');
  const layer = css.slice(css.indexOf('v150: mirrored'));
  assert.match(css, /\.bills-tile--right \{ align-items: flex-end; text-align: right/);
  assert.match(css, /\.bills-tile--left \{ align-items: flex-start; text-align: left/);
  assert.match(layer, /money-period button\.is-on/);
  assert.match(layer, /money-form\[hidden\] \{ display: none !important; \}/);
  assert.match(layer, /expense-money-input input \{[^}]*border: 0 !important/);
  assert.match(db, /member_income/);
  assert.match(db, /my_income/);
  assert.match(fs.readFileSync('index.html', 'utf8'), /js\/money\.js/);
  assert.match(fs.readFileSync('sw.js', 'utf8'), /couple-pwa-v254/);
  assert.match(fs.readFileSync('sw.js', 'utf8'), /money\.js/);
  const sql = fs.readFileSync('supabase/migrations/20261227180000_member_income.sql', 'utf8');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /user_id = auth\.uid\(\)/);
});
