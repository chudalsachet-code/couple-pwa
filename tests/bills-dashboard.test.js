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

test('dashboard calc: next payment is soonest, installment uses next amount', () => {
  const S = loadSettle();
  const items = [
    { id: 'rent', description: 'Rent', amount: 1500, next_due: '2027-01-05', billing_cycle: 'monthly', is_active: true },
    { id: 'phone', kind: 'installment', description: 'Phone', amount: 50, total_amount: 230, payments_made: 4, next_due: '2026-12-28', billing_cycle: 'weekly', is_active: true },
    { id: 'sim', description: 'SIM', amount: 30, next_due: '2026-12-27', billing_cycle: 'monthly', is_active: true },
  ];
  const dash = S.billsDashboard(items, '2026-12-27');
  assert.equal(dash.next.bill.id, 'sim');
  assert.equal(dash.next.type, 'regular');
  assert.equal(dash.next.relative, 'Today');
  assert.equal(dash.next.cents, 3000);
  // Last installment payment shrinks to the remaining $30.
  assert.equal(dash.upcoming[1].bill.id, 'phone');
  assert.equal(dash.upcoming[1].type, 'installment');
  assert.equal(dash.upcoming[1].cents, 3000);
  assert.equal(dash.upcoming[1].relative, 'Tomorrow');
});

test('dashboard calc: due 7/30 windows include overdue, skip paused/finished/invalid', () => {
  const S = loadSettle();
  const items = [
    { id: 'late', description: 'Power', amount: 80, next_due: '2026-12-24', is_active: true },
    { id: 'soon', description: 'Water', amount: 40, next_due: '2027-01-03', is_active: true },
    { id: 'month', description: 'Rent', amount: 1000, next_due: '2027-01-20', is_active: true },
    { id: 'far', description: 'Insurance', amount: 200, next_due: '2027-03-01', is_active: true },
    { id: 'paused', description: 'Gym', amount: 20, next_due: '2026-12-28', is_active: false },
    { id: 'done', kind: 'installment', description: 'TV', amount: 50, total_amount: 100, payments_made: 2, next_due: '2026-12-28', is_active: true },
    { id: 'bad', description: 'Broken', amount: 10, next_due: 'soon', is_active: true },
    { id: 'zero', description: 'Free', amount: 0, next_due: '2026-12-28', is_active: true },
  ];
  const dash = S.billsDashboard(items, '2026-12-27');
  assert.equal(dash.next.bill.id, 'late');
  assert.equal(dash.next.relative, 'Overdue 3 days');
  assert.deepEqual({ ...dash.due7 }, { count: 2, cents: 12000 });   // overdue + Jan 3
  assert.deepEqual({ ...dash.due30 }, { count: 3, cents: 112000 }); // + Jan 20
  assert.equal(dash.upcoming.length, 4); // far one still in timeline pool
  assert.equal(S.billsDashboard([], '2026-12-27').next, null);
  assert.equal(S.relativeLabel('2027-01-05', '2026-12-27'), 'In 9 days');
});

test('dashboard calc: upcoming timeline capped at 5, date order', () => {
  const S = loadSettle();
  const items = Array.from({ length: 7 }, (_, i) => ({
    id: 'b' + i, description: 'Bill ' + i, amount: 10 + i,
    next_due: `2027-01-${String(10 - i).padStart(2, '0')}`, is_active: true,
  }));
  const dash = S.billsDashboard(items, '2026-12-27');
  assert.equal(dash.upcoming.length, 5);
  assert.deepEqual(dash.upcoming.map(p => p.date),
    ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
});

test('no section + buttons: Add transaction is the only add entry', () => {
  const js = read('js/expenses.js');
  assert.doesNotMatch(js, /class="mini-add"/);
  assert.doesNotMatch(js, /installment-add-toggle|recurring-add-toggle|everyday-add-toggle/);
  assert.doesNotMatch(js, /data-empty-add|Add one<\/button>/);
  assert.match(js, /button:'\+ Add transaction'/);
  // Money lent add stays inside the Show section.
  assert.match(js, /id="loan-body"[\s\S]*id="loan-add-toggle"/);
  // Empty states are one quiet line.
  assert.match(js, /<p class="mini-empty">No installments yet\.<\/p>/);
});

test('dashboard markup: next payment, due tiles, settle, timeline', () => {
  const js = read('js/expenses.js');
  assert.match(js, /billsDashboard\(bills, today\)/);
  assert.match(js, /Next payment ·/);
  assert.match(js, /dash-ring" style="--pct:/);
  assert.match(js, /isMine\(nextPay\.bill\) \? `<button[^>]*data-pay-recurring=/, 'pay action own only');
  assert.match(js, /dueTile\('Due in 7 days', dash\.due7, 'right'\)/);
  assert.match(js, /dueTile\('Due in 30 days', dash\.due30, 'left'\)/);
  assert.match(js, /<span>Everyday<\/span>/);
  assert.match(js, /<span>Money lent<\/span>/);
  assert.match(js, /Everyone is square/);
  assert.match(js, /dash-upcoming[\s\S]*dash\.upcoming\.map\(timelineRow\)/);
  assert.match(js, /dash-chip/);
});

test('dashboard CSS: full-width sections, theme-token decoration', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('Bills dashboard (v128)'));
  assert.match(layer, /#view-expenses>\*:not\(\.form-sheet\):not\(\.sheet-scrim\)\{\s*width:100%/);
  assert.match(layer, /\.mini-section\{align-self:stretch/);
  assert.match(layer, /\.dash-next\{[^}]*background:var\(--hero-panel/);
  assert.match(layer, /\.dash-ring\{[^}]*conic-gradient\(var\(--sun-terra/);
  assert.match(layer, /\.dash-stats\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(layer, /\.dash-tl-date\{[^}]*background:var\(--sun-recess\)/);
  const desk = read('desktop.css');
  assert.match(desk, /\.dash-stats \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(desk, /\.dash-upcoming \{ grid-column: 1 \/ -1; \}/);
  assert.match(read('sw.js'), /couple-pwa-v155/);
});
