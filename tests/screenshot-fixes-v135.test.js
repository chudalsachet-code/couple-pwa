'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const layer = () => { const css = read('themes.css'); return css.slice(css.indexOf('v135: screenshot fixes')); };

test('pay rates: $ clear of digits, 48px controls, no nested pay-cycle card', () => {
  const css = layer();
  assert.match(css, /\.pay-rate-input \{[\s\S]*?padding: 0 10px 0 30px !important/);
  assert.match(css, /\.pay-rate-input \{[\s\S]*?height: var\(--input-h\)/);
  assert.match(css, /\.company-pay-schedule \{[\s\S]*?border: 0; border-top: 1px solid var\(--sun-line\);[\s\S]*?background: transparent/);
  assert.match(css, /#view-pay \{[^}]*padding-bottom: calc\(110px/);
  const pay = read('js/pay.js');
  assert.doesNotMatch(pay, /<strong>Pay cycle<\/strong>/);
  assert.match(pay, /pay-frequency-label"><span>Pay cycle<\/span>/);
  assert.doesNotMatch(pay, /<span>Frequency<\/span>/);
});

test('home: one surface, left-aligned stats, transparent header, no stray border', () => {
  const css = layer();
  assert.match(css, /\.hm-card, \.home-page \.hm-stat, \.home-page \.hm-actions button \{[\s\S]*?background: var\(--sun-card\) !important/);
  assert.match(css, /\.hm-stat \{[\s\S]*?text-align: left; justify-items: start/);
  assert.match(css, /\.hm-stat span \{[\s\S]*?min-height: 2\.5em/);
  assert.match(css, /\.app-header, :root\[data-palette="glass"\] \.app-header \{[\s\S]*?background: transparent !important/);
  assert.match(css, /\.hm-next\.has-company[\s\S]*?border: var\(--border-card\) !important; box-shadow: var\(--shadow-card\)/);
  assert.match(css, /\.hm-actions button > span:first-child \{[\s\S]*?background: var\(--icon-chip-bg\) !important/);
});

test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v156/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v156'/);
});
