const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs');
const exp = fs.readFileSync('js/expenses.js', 'utf8');
const ui = fs.readFileSync('js/ui.js', 'utf8');
test('period switch is section-only, no refetch or full render', () => {
  assert.match(exp, /function updateMoneySection\(\)/);
  assert.match(exp, /old\.replaceWith\(next\)/);
  assert.match(exp, /moneyCache = new Map\(\)/);
  assert.match(exp, /summarizeCached\(moneyPeriod\)/);
  const bind = exp.slice(exp.indexOf('function bindMoneyControls'), exp.indexOf('let renderSeq'));
  assert.doesNotMatch(bind, /moneyPeriod = btn\.dataset\.moneyPeriod; render/);
  assert.match(bind, /updateMoneySection\(\)/);
});
test('bills render fetches in parallel, no duplicate members call', () => {
  assert.match(exp, /await Promise\.all\(\[\s*settle\(window\.DB\.listExpenses\(\)\)/);
  assert.strictEqual((exp.match(/listHouseholdMembers\(\)/g) || []).length, 1);
  assert.strictEqual((exp.match(/listShifts\(\)/g) || []).length, 1);
});
test('masker and swipe observers are scoped to changed subtrees', () => {
  assert.match(ui, /function applyAmounts\(scopes\)/);
  assert.match(ui, /function flipAmounts\(\)/);
  assert.match(ui, /scopes\.forEach\(scope => enhanceSwipeRows\(scope\)\)/);
  assert.doesNotMatch(ui, /requestAnimationFrame\(\(\) => \{ swipeEnhanceQueued = false; enhanceSwipeRows\(\); \}\)/);
});
test('sw v181', () => { assert.match(fs.readFileSync('sw.js', 'utf8'), /couple-pwa-v181/); });
