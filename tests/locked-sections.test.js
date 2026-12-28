const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const pay = fs.readFileSync('js/pay.js', 'utf8');
const exp = fs.readFileSync('js/expenses.js', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');

test('pay rates collapse locked once set, Show/Edit/Save/Cancel', () => {
  assert.match(pay, /ratesAllSet/);
  assert.match(pay, /id="rates-show"/);
  assert.match(pay, /id="rates-edit"/);
  assert.match(pay, /id="rates-hide"/);
  assert.match(pay, /id="rates-save"/);
  assert.match(pay, /id="rates-cancel"/);
  assert.match(pay, /ratesLocked \? 'disabled readonly'/);
  assert.match(pay, /couple_pwa_rates_view/);
  // no per-keystroke autosave: batch save only
  assert.doesNotMatch(pay, /querySelectorAll\('\.pay-rate-input'\)\.forEach/);
  assert.match(pay, /Rates saved and locked/);
});

test('my income hides once set with Show/Edit', () => {
  assert.match(exp, /id="income-show"/);
  assert.match(exp, /id="income-hide"/);
  assert.match(exp, /Set and locked/);
  assert.match(exp, /couple_pwa_income_view/);
  assert.match(exp, /incomeMode = 'collapsed'; setIncomePref\('collapsed'\)/);
});

test('sw v212', () => assert.match(sw, /v220/));

test('company colours exact everywhere, duplicates blocked', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const roster = fs.readFileSync('js/roster.js', 'utf8');
  const themes = fs.readFileSync('themes.css', 'utf8');
  // Payday planner date box + name use the company's exact colour
  assert.match(pay, /pd-date" style="\$\{window\.UI\.companyVars\(x\.color\)\}"/);
  assert.match(themes, /\.pd-date \{ background: var\(--company/);
  // conflict helper: exact + too-close, same company excluded
  assert.match(db, /companyColorConflict/);
  assert.match(db, /colorDistance/);
  assert.match(db, /d < 64/);
  // picker disables taken swatches naming the company; save validates
  assert.match(roster, /used by/);
  assert.match(roster, /too close to/);
  assert.match(roster, /colorClashError/);
  assert.match(roster, /is-taken/);
});
