const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');

test('v267 life sections expand in place, never re-render on toggle', () => {
  const life = read('js/life.js');
  // Body always in the DOM, hidden while closed (Money borrowed, Voice
  // add, goals, budgets, receipt, prices, weekly, chores, pantry, docs,
  // gifts, car, free, rosterphoto, payslip all share this shell).
  assert.match(life, /<div class="life-body"\$\{open \? '' : ' hidden'\}>/);
  assert.doesNotMatch(life, /\$\{open \? `<div class="life-body">/);
  // Toggle flips the existing body; refreshAll only as a no-body fallback.
  const toggle = life.slice(life.indexOf('[data-life-toggle]'));
  assert.match(toggle, /body\.hidden = !nowOpen; return;/);
  assert.match(toggle, /t\.closest\('\[data-life-sec\]'\)\?\.querySelector\(':scope > \.life-body'\)/);
  // No autofocus / scrollIntoView in the toggle path.
  const handler = toggle.slice(0, toggle.indexOf('const delBtn'));
  assert.doesNotMatch(handler, /scrollIntoView|\.focus\(/);
});

test('v267 hidden life body really hides despite display:grid', () => {
  assert.match(read('phase1.css'), /\.life-body\[hidden\]\{display:none!important\}/);
});

test('v267 re-render expands keep scroll via anchor, money/dash anchored', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /anchorKey/);
  assert.match(ui, /sc\.scrollTop=Math\.max\(0,sc\.scrollTop\+delta\)/);
  assert.match(ui, /n\.focus\(\{ preventScroll: true \}\)/);
  assert.match(read('js/expenses.js'), /headTop = old\.getBoundingClientRect\(\)\.top/);
  assert.match(read('js/phase1.js'), /cardTop=card\?\.getBoundingClientRect\(\)\.top/);
  // Money lent + bill cards already flip in place.
  const exp = read('js/expenses.js');
  assert.match(exp, /body\.hidden=!loansOpen/);
  assert.match(exp, /actions\.hidden=!actions\.hidden/);
});

test('v267 version pins', () => {
  assert.match(read('sw.js'), /couple-pwa-v267/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v267'/);
});
