'use strict';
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
const today = '2026-12-27';
const bill = (id, next_due, extra = {}) => ({ id, description: id, amount: 50, next_due, billing_cycle: 'monthly', is_active: true, ...extra });

test('urgency: overdue red, due within 3 days amber, later plain', () => {
  const S = loadSettle();
  assert.equal(S.urgency('2026-12-26', today), 'is-overdue');
  assert.equal(S.urgency('2026-12-27', today), 'is-due-soon');
  assert.equal(S.urgency('2026-12-30', today), 'is-due-soon');
  assert.equal(S.urgency('2026-12-31', today), '');
  assert.equal(S.urgency('nope', today), '');
});

test('badge count: bills + installments due <=3d incl overdue, paused/finished excluded', () => {
  const S = loadSettle();
  const items = [
    bill('overdue', '2026-12-20'), bill('today', '2026-12-27'), bill('in3', '2026-12-30'),
    bill('in4', '2026-12-31'), bill('paused', '2026-12-28', { is_active: false }),
    bill('inst', '2026-12-29', { kind: 'installment', total_amount: 200, payments_made: 1 }),
    bill('done', '2026-12-28', { kind: 'installment', total_amount: 100, payments_made: 2 }),
  ];
  assert.equal(S.dueSoonCount(items, today), 4);
  assert.equal(S.billsDashboard(items, today).due3.count, 4);
  assert.equal(S.dueSoonCount([], today), 0);
});

test('setAppBadge feature-checked, cleared at zero, updated on Bills + Home render', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /'setAppBadge' in navigator/);
  assert.match(ui, /'clearAppBadge' in navigator/);
  assert.match(read('js/expenses.js'), /updateAppBadge\?\.\(dash\.due3\.count\)/);
  assert.match(read('js/home.js'), /updateAppBadge\?\.\(window\.Settle\.dueSoonCount/);
});

test('due-soon colour wired in Bills rows/dashboard and Home dues, theme tokens', () => {
  const exp = read('js/expenses.js'), home = read('js/home.js'), css = read('themes.css');
  assert.match(exp, /days <= 3\) return \{ badge: 'is-due-soon'/);
  assert.match(exp, /dash-tl-row \$\{p\.urgency\}/);
  assert.match(exp, /dash-next \$\{nextPay\.urgency\}/);
  assert.match(home, /hm-due-row \$\{window\.Settle\.urgency/);
  assert.match(home, /due-badge/);
  const layer = css.slice(css.indexOf('v183: due within 3 days'));
  assert.match(layer, /\.is-due-soon[\s\S]*?var\(--sun-mustard\)/);
  assert.match(layer, /\.is-overdue[\s\S]*?var\(--danger\)/);
  assert.match(layer, /inset 4px 0 0/);
  assert.doesNotMatch(layer, /#[0-9a-fA-F]{3,8}/);
});

test('SW v204', () => {
  assert.match(read('sw.js'), /couple-pwa-v204/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v204'/);
});
