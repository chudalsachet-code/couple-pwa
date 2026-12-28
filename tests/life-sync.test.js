const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function load() {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/life.js'), 'utf8'),
    { window, document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} }, setTimeout, clearTimeout });
  return window.LifeView;
}
const base = (x) => ({ goals: [], budgets: {}, free: {}, dates: [], ...x });

test('a deleted item or budget is not brought back by a stale copy', () => {
  const L = load();
  const mine = base({ removed: { 'goals:1': { at: 2, gone: true }, 'budgets:food': { at: 2, gone: true } } });
  const stale = base({ goals: [{ id: '1' }, { id: '2' }], budgets: { Food: 10 } });
  const out = L.mergeLife(mine, stale);
  assert.equal(out.goals.map((g) => g.id).join(), '2');
  assert.equal(Object.keys(out.budgets).length, 0);
});

test('a newer undo beats an older deletion', () => {
  const L = load();
  const out = L.mergeLife(base({ goals: [{ id: '1' }], removed: { 'goals:1': { at: 5, gone: false } } }),
    base({ removed: { 'goals:1': { at: 2, gone: true } } }));
  assert.equal(out.goals.length, 1);
});

test('the fixed header steps aside while the assistant is open', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '../redesign.css'), 'utf8'), /body\.ai-page-locked \.app-shell>header\.app-header\{visibility:hidden/);
});
