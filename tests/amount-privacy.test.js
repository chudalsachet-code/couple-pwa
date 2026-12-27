'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('amounts hidden by default on every load, never persisted', () => {
  assert.match(read('index.html'), /<html lang="en" data-amounts="hidden">/);
  const ui = read('js/ui.js');
  assert.match(ui, /let amountsHidden = true;/);
  const module = ui.slice(ui.indexOf('Amount privacy'), ui.indexOf('window.UI ='));
  assert.doesNotMatch(module, /localStorage|sessionStorage/);
  assert.match(module, /visibilitychange[\s\S]*setAmountsHidden\(true\)/);
  assert.match(module, /pagehide[\s\S]*setAmountsHidden\(true\)/);
  // Auto-hide 5 minutes after reveal; timer cleared/reset on any state change.
  assert.match(module, /clearTimeout\(amtAutoHideTimer\)/);
  assert.match(module, /setTimeout\(\(\) => setAmountsHidden\(true\), 5 \* 60 \* 1000\)/);
});

test('masking covers Home/Pay/Bills, skips forms and AI, XXX.XX mask', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /AMT_SCOPES = '#view-home, #view-pay, #view-expenses'/);
  assert.match(ui, /AMT_SKIP = 'form, \.form-sheet, \.expense-form-card, input/);
  assert.match(ui, /return sign \+ '\$XXX\.XX'/);
  assert.match(ui, /span\.className = 'amt'/);
  assert.match(ui, /minWidth/);
  // aria-label/title leaks are scrubbed too
  assert.match(ui, /data-real-/);
});

test('tap amount toggles all; no eye button anywhere', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /e\.target\.closest\('\.amt'\)/);
  for (const f of ['js/ui.js', 'js/home.js', 'js/pay.js', 'js/expenses.js', 'themes.css']) {
    assert.doesNotMatch(read(f), /amt-eye|data-amt-eye/, f);
  }
});

test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v151/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v151'/);
});
