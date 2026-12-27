'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');

function loadUI() {
  const window = {};
  const localStorage = { getItem: () => null, setItem: () => {} };
  const document = { documentElement: { dataset: {} }, querySelectorAll: () => [], addEventListener: () => {} };
  const fn = new Function('window', 'document', 'localStorage', 'navigator', 'location', read('js/ui.js') + '; return window.UI;');
  try { return fn(window, document, localStorage, {}, { href: '' }); } catch (_) { return window.UI; }
}

test('expenseSymbol reads the name first, then category', () => {
  const ui = read('js/ui.js');
  const block = ui.slice(ui.indexOf('const EXPENSE_SYMBOLS'), ui.indexOf('const companyVars'));
  const expenseSymbol = new Function(block + '; return expenseSymbol;')();
  assert.equal(expenseSymbol('TV', 'Afterpay'), '📺');
  assert.equal(expenseSymbol('Hoka Shoes', 'Afterpay'), '👟');
  assert.equal(expenseSymbol('Car Seat', 'Afterpay'), '💺');
  assert.equal(expenseSymbol('Jug', ''), '🫙');
  assert.equal(expenseSymbol('Bulb', ''), '💡');
  assert.equal(expenseSymbol('Photo frame', ''), '🖼️');
  assert.equal(expenseSymbol('Speaker', ''), '🔊');
  assert.equal(expenseSymbol('House Rent', 'Rent'), '🏠');
  assert.equal(expenseSymbol('Groceries', 'Groceries'), '🛒');
  assert.equal(expenseSymbol('Electricity', 'Utilities'), '⚡');
  assert.equal(expenseSymbol('Internet', ''), '🌐');
  assert.equal(expenseSymbol('Phone plan', ''), '📱');
  assert.equal(expenseSymbol('Water bill', ''), '💧');
  assert.equal(expenseSymbol('Fuel', 'Transport'), '⛽');
  assert.equal(expenseSymbol('Flight to Sydney', ''), '✈️');
  assert.equal(expenseSymbol('Something unknown', 'Mystery'), '🧾');
  assert.equal(expenseSymbol('', 'Coffee'), '☕');
  assert.ok((block.match(/\/[^/]+\/, '/g) || []).length >= 40);
});

test('symbols applied on Home, Bills, dashboard, upcoming and money categories', () => {
  assert.match(read('js/home.js'), /UI\.expenseSymbol\(item\.description, item\.category\)/);
  assert.match(read('js/home.js'), /UI\.expenseSymbol\(row\.description, row\.category\)/);
  const exp = read('js/expenses.js');
  for (const call of ['bill.description, bill.category', 'plan.description, plan.category', 'nextPay.bill.description', 'r.description, r.category', 'p.bill.description, p.bill.category', 'c.name, c.name'])
    assert.ok(exp.includes(call), call);
  assert.match(read('themes.css'), /v187: expense symbols[\s\S]*?font-size: 20px/);
  assert.match(read('sw.js'), /couple-pwa-v187/);
});
