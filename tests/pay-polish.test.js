const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('pay cycle full-width row, fields 160-200px, single source in pay.css', () => {
  const pay = read('pay.css');
  assert.match(pay, /#view-pay \.company-pay-schedules \{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(pay, /#view-pay \.company-pay-schedule \{[^}]*grid-template-columns:84px minmax\(0,1fr\)/);
  assert.match(pay, /#view-pay \.company-pay-fields \{[^}]*repeat\(2,minmax\(160px,200px\)\)/);
  assert.match(pay, /#view-pay \.company-pay-fields select[^{]*\{[^}]*min-width:160px; max-width:200px/);
  assert.match(pay, /#view-pay \.company-pay-schedule small \{[^}]*white-space:nowrap/);
  assert.doesNotMatch(read('ui-refresh.css'), /company-pay|pay-anchor/);
  assert.doesNotMatch(read('desktop.css'), /\.pay-rate-row > div/);
});

test('mobile pay cycle stacks full width', () => {
  const pay = read('pay.css');
  assert.match(pay, /@media \(max-width:560px\) \{[\s\S]*?#view-pay \.company-pay-fields \{ grid-template-columns:minmax\(0,1fr\)/);
  assert.match(pay, /@media \(max-width:560px\) \{[\s\S]*?max-width:none/);
});

test('rates card spans desktop, companies two-up, $ prefix, exact company pill', () => {
  const desk = read('desktop.css');
  assert.match(desk, /#view-pay \.pay-rates-card,\s*\n\s*#view-pay \.pay-shift-details, #view-pay \.pd-card \{ grid-column: 1 \/ -1/);
  assert.match(desk, /#view-pay \.pay-rates-list \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  const js = read('js/pay.js');
  assert.match(js, /class="card pay-rates-card"/);
  assert.equal((js.match(/pay-rate-control/g) || []).length, 3);
  assert.match(js, /company-pill" style="\$\{window\.UI\.companyVars\(c\.color\)\}"/);
  assert.match(read('pay.css'), /\.pay-rate-input \{[^}]*padding:10px 10px 10px 26px/);
});

test('sidebar guard unconditional across palettes, SW v142', () => {
  const desk = read('desktop.css');
  assert.match(desk, /html:root \.app-shell nav\.bottom-nav\.bottom-nav-6,/);
  assert.match(desk, /justify-content: flex-start; align-content: flex-start/);
  assert.match(desk, /flex: 0 0 48px; height: 48px/);
  assert.match(read('sw.js'), /couple-pwa-v242/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v242'/);
});
