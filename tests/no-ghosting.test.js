'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');
const css = read('themes.css');
const layer = css.slice(css.indexOf('v141: no ghosting'));

test('v141 ghosting: no blur, no entrance animation, instant tabs', () => {
  assert.match(layer, /\*, \*::before, \*::after \{\s*backdrop-filter: none !important/);
  assert.match(layer, /--glass-blur: none/);
  assert.match(layer, /\.tab-view\.hidden \{ display: none !important; \}/);
  assert.match(layer, /\.tab-view:not\(\.hidden\) \{ animation: none !important; \}/);
  assert.match(layer, /details\[open\] > \.header-more-popover \{ animation: none !important; \}/);
  assert.match(layer, /background-color: var\(--sun-card\)/);
});

test('v142 sheets close on tab switch, keyboard never auto-opens', () => {
  const ui = read('js/ui.js'), app = read('js/app.js');
  assert.match(ui, /const closeAllSheets = \(\) => \{/);
  assert.match(ui, /openSheets\.clear\(\)/);
  assert.match(app, /window\.UI\?\.closeAllSheets\?\.\(\)/);
  assert.match(app, /window\.AIWidget\?\.close\?\.\(\)/);
  assert.match(app, /document\.activeElement\.blur\(\)/);
  assert.doesNotMatch(read('index.html'), /autofocus/);
});

test('v141 sign-in never flashes with a stored session', () => {
  const html = read('index.html'), app = read('js/app.js');
  assert.match(html, /id="boot-splash"/);
  assert.match(html, /js\/boot\.js/);
  assert.match(read('js/boot.js'), /auth-token/);
  assert.match(layer, /html\[data-booting\] #auth-screen \{ display: none !important; \}/);
  assert.match(app, /getElementById\('boot-splash'\)\?\.remove\(\)/);
});

test('v141 cached content stays, admin tabs normal, history date labelled', () => {
  assert.match(read('js/roster.js'), /keep last painted roster, no blank flash/);
  assert.match(read('js/expenses.js'), /background refresh keeps current content/);
  assert.match(layer, /\.admin-tabs \{\s*display: grid !important; grid-template-columns: repeat\(3/);
  assert.match(read('js/history.js'), /hx-date-label/);
  assert.match(read('js/history.js'), /Any date/);
  assert.match(layer, /padding-bottom: calc\(124px/);
  assert.match(read('sw.js'), /couple-pwa-v218/);
});
