const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const read = p => fs.readFileSync(p, 'utf8');

function load() {
  const sandbox = { console, setTimeout, document: { addEventListener() {}, querySelector: () => null },
    localStorage: { length: 0, key: () => null, getItem: () => null } };
  sandbox.window = sandbox;
  sandbox.window.PayUtils = { durationHours: () => 6.5, getDayType: () => 'weekday' };
  sandbox.window.DB = { getRateForCompany: () => 30 };
  vm.createContext(sandbox);
  vm.runInContext(read('js/transfers.js'), sandbox);
  return sandbox.window.ExportView;
}
const data = {
  household: {
    expenses: [{ description: '=Groceries', amount: 40, spent_on: '2026-12-20', category: 'Food' },
      { description: 'Old', amount: 5, spent_on: '2026-01-01', category: 'Food' }],
    recurring_expenses: [{ description: 'Rent', amount: 1517, next_due: '2027-01-05', category: 'Home', billing_cycle: 'Monthly' }],
    shifts: [{ shift_date: '2026-12-21', person: 'Sachet', company: 'Rose Lodge', start_time: '07:30', end_time: '14:00', entry_type: 'Shift' }],
    shopping: [{ name: 'Milk', checked: false }],
    reminders: [{ title: 'Rent due', remind_at: '2027-01-05T09:00:00' }] },
  life: { goals: [{ name: 'Trip', target: 2000 }], duel: { games: [{ day: '2026-12-28', mode: 'couple', players: ['A', 'B'], answers: { A: [0, 1, 0] } }] } },
  food: [{ date: '2026-12-28', meal: 'Dinner', description: 'Momo', kcal: 420 }],
  settings: { prefs: { text: 'large' } } };

test('v222 one-file CSV: sections, BOM, formula-safe, date range', () => {
  const ex = load();
  const csv = ex.buildCSV(data, ['bills', 'pay', 'game'], '2026-12-01', '2026-12-31');
  assert.ok(csv.startsWith('﻿'));
  assert.match(csv, /"BILLS"/); assert.match(csv, /"PAY"/); assert.match(csv, /"GAME"/);
  assert.doesNotMatch(csv, /"SHOP"/);
  assert.match(csv, /"'=Groceries"/); // formula neutralised
  assert.doesNotMatch(csv, /"Old"/); // out of range
  assert.match(csv, /"195\.00"/); // 6.5h x $30 est pay
  assert.doesNotMatch(csv, /"Rent"/); // next due Jan, outside range
  assert.match(ex.buildCSV(data, ['bills']), /"Rent"/); // no range = everything
});
test('v222 JSON backup keeps only picked sections', () => {
  const ex = load();
  const json = JSON.parse(ex.buildJSON(data, ['bills', 'food'], '2026-12-01', ''));
  assert.equal(json.app, 'couple-pwa');
  assert.equal(json.household.expenses.length, 1);
  assert.equal(json.food.length, 1);
  assert.equal(json.household.shifts, undefined);
  assert.equal(json.life, undefined);
});
test('v222 counts + sheet wiring: More Export, checkboxes, share/download', () => {
  const ex = load();
  const c = ex.counts(data);
  assert.equal(c.bills, 3); assert.equal(c.shop, 1); assert.equal(c.game, 1); assert.equal(c.food, 1);
  assert.deepEqual(ex.SECTIONS.map(s => s[0]),
    ['bills', 'shifts', 'pay', 'shop', 'reminders', 'life', 'game', 'food', 'settings']);
  assert.match(read('index.html'), /data-open-export/);
  const src = read('js/transfers.js');
  assert.match(src, /rd-sheet rd-export/); // object-expand panel
  assert.match(src, /data-ex-all/); assert.match(src, /navigator\.share/);
  assert.match(src, /Excel \(CSV\)/); assert.match(src, /Backup \(JSON\)/);
  assert.match(read('sw.js'), /couple-pwa-v236/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v236'/);
});
