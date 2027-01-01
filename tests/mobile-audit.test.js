const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const themes = read('themes.css');
const layer = themes.slice(themes.indexOf('Mobile audit fix layer (v122)'));

test('mobile audit: nav geometry matches robot math, SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v245/);
  const sunlit = read('sunlit.css');
  assert.doesNotMatch(sunlit, /\.bottom-nav \{[^}]*margin-bottom/);
  assert.match(sunlit, /\.bottom-nav \{[^}]*border-top: 1px/);
  assert.match(layer, /--bot-nav-top:calc\(73px/);
  assert.match(layer, /\.app-shell\{padding-bottom:calc\(var\(--bot-nav-top/);
});

test('mobile audit: home rows have mobile grid layout + progress bar', () => {
  assert.match(layer, /\.hm-due-row\{display:grid/);
  assert.match(layer, /\.hm-event\{display:grid/);
  assert.match(layer, /\.hm-dues-progress\{height:8px/);
  assert.match(layer, /\.hm-next:not\(\.has-company\) \.hm-next-label/);
});

test('mobile audit: invisible text fixes', () => {
  assert.match(layer, /\.type-chips\.has-slide-pill button\[aria-checked="true"\]\{color:var\(--on-accent\)\}/);
  assert.match(layer, /\.yr-day\.is-selected\.is-today\{background:var\(--accent-fill\)!important\}/);
  assert.match(layer, /\.mini-owes-btn\{background:var\(--sun-card\)/);
  assert.match(layer, /\.roster-toast strong\{color:var\(--sun-ink\)\}/);
  assert.match(layer, /:root\[data-theme="dark"\]\{[^}]*--surface:var\(--sun-card\)/);
});

test('mobile audit: pay/bills overflow + tap targets', () => {
  assert.match(layer, /pay-person-strip\{display:grid;grid-auto-flow:column/);
  assert.match(layer, /pay-hero-stats\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
  assert.match(layer, /#view-expenses \.mini-card\{display:block\}/);
  assert.match(layer, /\.mini-head \.mini-add\{width:44px;height:44px/);
  assert.match(layer, /\.cal-segmented button\{min-height:44px\}/);
  assert.match(layer, /\.admin-tabs button\{flex:1 1 30%;min-height:44px\}/);
});

test('mobile audit: js fixes wired', () => {
  const exp = read('js/expenses.js');
  assert.match(exp, /card\.scrollTop = 0/);
  assert.match(exp, /is-selected',c===chip/);
  assert.ok(exp.indexOf('id="expense-feedback"') < exp.indexOf('id="expense-save"'));
  assert.ok(exp.indexOf('Paid by') < exp.indexOf('expense-cat-chips'));
  assert.doesNotMatch(read('js/roster.js'), /popover\.style\.maxWidth/);
});
