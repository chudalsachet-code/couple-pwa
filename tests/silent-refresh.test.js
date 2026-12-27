const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');

test('setHTML skips identical markup and restores state when changed', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /function setHTML\(el, html\)/);
  assert.match(ui, /if \(el\.__html === html\) return false;/);
  assert.match(ui, /details\[open\], \[aria-expanded="true"\], \.is-open/);
  assert.match(ui, /window\.scrollTo\(\{ top: y, left: 0, behavior: 'instant' \}\)/);
  assert.match(ui, /focus\(\{ preventScroll: true \}\)/);
  assert.match(ui, /setHTML, toggleAmounts/);
});

test('every main view renders through setHTML and skips rebinding when unchanged', () => {
  for (const f of ['js/home.js', 'js/expenses.js', 'js/pay.js', 'js/shopping.js', 'js/reminders.js', 'js/history.js'])
    assert.match(read(f), /window\.UI\.setHTML\(/, f);
  for (const f of ['js/expenses.js', 'js/pay.js', 'js/shopping.js', 'js/reminders.js'])
    assert.match(read(f), /if \(!window\.UI\.setHTML\(.+__html\)\) return;/, f);
});

test('background refresh never replaces content with a loading spinner', () => {
  assert.match(read('js/expenses.js'), /if \(!root\.querySelector\('\.bills-dash'\)\) root\.innerHTML = '<div class="expense-loading">/);
  assert.match(read('js/reminders.js'), /if \(!root\.querySelector\('\.reminder-card'\)\)/);
  assert.match(read('js/home.js'), /if \(!root\.querySelector\('\.home-page'\)\)/);
});

test('auto-refresh skips fresh data; visibility needs 60s away', () => {
  const app = read('js/app.js');
  assert.match(app, /const dataFresh = \(\) => Date\.now\(\) - lastDataAt < 60000;/);
  assert.match(app, /if \(silent && dataFresh\(\)\) return;/);
  assert.match(app, /Date\.now\(\) - hiddenAt > 60000/);
  assert.doesNotMatch(app, /hiddenAt > 30000/);
});

test('refresh preserves scroll and suppresses entrance animation', () => {
  const app = read('js/app.js'), css = read('themes.css');
  assert.match(app, /const keepY = window\.scrollY;/);
  assert.match(app, /renderTab\(active, \{ refresh: true \}\)/);
  assert.match(app, /renderTab\(currentTab, \{ refresh: true \}\)/);
  assert.match(css, /html\[data-refreshing\] \.tab-view:not\(\.hidden\)[^{]*\{[^}]*animation: none !important;/s);
});

test('tapping the current tab does nothing; realtime coalesces', () => {
  const app = read('js/app.js');
  assert.match(app, /if \(bootedTab && safeTab === currentTab/);
  assert.match(app, /setTimeout\(flushRealtime, 800\)/);
});

test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v162/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v162'/);
});
