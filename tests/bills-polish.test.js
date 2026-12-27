const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(f, 'utf8');
test('Bills hero has no art spill, subpanels equal', () => {
  const css = read('styles.css');
  assert.match(css, /#view-expenses \.expense-hero::before,\s*#view-expenses \.expense-hero::after \{ content: none !important/);
  assert.match(css, /#view-expenses \.mini-stats \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});
test('Add transaction is a 56px pill, sections natural height', () => {
  const css = read('styles.css'), desk = read('desktop.css');
  assert.match(css, /#view-expenses > \.sheet-open \{[^}]*height: 56px; min-height: 56px; max-height: 56px/);
  assert.match(css, /#view-expenses \.mini-section \{ align-self: start; height: auto; \}/);
  assert.match(desk, /#view-expenses:not\(\.hidden\) \{[^}]*align-items: start/);
  assert.match(desk, /#view-expenses > \.sheet-open \{/);
  assert.doesNotMatch(desk, /bottom-nav-6\.has-slide-pill/);
});
test('swipe delete fully hidden until swipe or hover, no red peek', () => {
  const css = read('styles.css');
  assert.match(css, /:root\[data-palette\] \.swipe-shell \{ overflow: hidden; border-radius: 18px/);
  assert.match(css, /\.swipe-shell > \.swipe-action \{ opacity: 0; visibility: hidden/);
  assert.match(css, /\.swipe-shell\.is-swipe-open > \.swipe-action/);
  assert.match(css, /\.swipe-shell:hover > \.swipe-action \{ opacity: 1/);
});
test('section add 40px, compact empty state with add link, sidebar guard unconditional', () => {
  const css = read('styles.css'), desk = read('desktop.css'), js = read('js/expenses.js');
  assert.match(css, /\.mini-head \.mini-add \{\s*width: 40px; height: 40px; min-height: 40px/);
  assert.match(css, /\.mini-empty::before \{ content: none !important/);
  assert.match(js, /mini-empty-line">No installments yet\. <button[^>]*data-empty-add="installment">Add one/);
  assert.match(desk, /nav\.bottom-nav\.bottom-nav-6 \{/);
  assert.doesNotMatch(desk, /bottom-nav-6\.has-slide-pill/);
  assert.match(read('sw.js'), /couple-pwa-v119/);
});
