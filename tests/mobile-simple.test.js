'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('header titles are one short word and header never wraps', () => {
  const app = read('js/app.js');
  assert.match(app, /expenses: 'Bills'/);
  assert.match(app, /shopping: 'Shop'/);
  assert.match(app, /reminders: 'Alerts'/);
  assert.doesNotMatch(app, /Bills & spending/);
  const css = read('mobile.css');
  assert.match(css, /\.app-header \{[^}]*height: calc\(64px/);
  assert.match(css, /\.app-header h2 \{[^}]*white-space: nowrap/);
  assert.match(css, /\.app-header h2 \{[^}]*text-overflow: ellipsis/);
  const html = read('index.html');
  assert.match(html, /<span>Shop<\/span>/);
  assert.match(html, /<span>Alerts<\/span>/);
  assert.match(html, /<span>Bills<\/span>/);
});

test('bills cards are minimal rows with actions on tap', () => {
  const js = read('js/expenses.js');
  assert.match(js, /class="mini-row" data-expand/);
  assert.match(js, /class="mini-actions" hidden/);
  assert.match(js, /data-expand.*aria-expanded/s);
  assert.match(js, /Due \$\{dateLabel\(bill\.next_due\)\} · \$\{variable \? 'Varies' : 'Fixed'\}/);
  // No essay text left on the page.
  for (const gone of ['OUR HOUSEHOLD', 'Regular bills due this month', 'What kind is it?', 'still to come back', 'Who owes whom'])
    assert.ok(!js.includes(gone), `still present: ${gone}`);
  const css = read('mobile.css');
  assert.match(css, /\.mini-row \{[^}]*min-height: 64px/);
  assert.match(css, /\.mini-actions\[hidden\] \{ display: none; \}/);
});

test('form is few words, big targets, category chips', () => {
  const js = read('js/expenses.js');
  assert.match(js, /<span>Name<\/span>/);
  assert.match(js, /cat-chip/);
  assert.match(js, /expense-cat-chips/);
  const css = read('mobile.css');
  assert.match(css, /font-size: 16px; min-height: 50px/); // no iOS zoom
  assert.match(css, /\.type-option \{ min-height: 52px/);
  assert.match(css, /\.cat-chip \{[^}]*min-height: 40px/);
});

test('Robot 1 peeks over bottom menu, smiles, blinks every 5s', () => {
  const js = read('js/widget.js');
  assert.match(js, /bot-peek/);
  assert.match(js, /is-peek/);
  assert.match(js, /style\(\) === 'classic' && !read\('pos_v1'\)/);
  const css = read('mobile.css');
  assert.match(css, /\.ai-widget-root\.is-peek \{[^}]*bottom: calc\(var\(--tabbar/);
  assert.match(css, /\.ai-widget-root\.is-peek \.ai-widget-launcher \{[^}]*width: 64px; height: 64px/);
  assert.match(css, /\.ai-bot-classic \.bot-eyes \{[^}]*animation: bot-blink-5 5s infinite/);
  assert.match(css, /@keyframes bot-blink-5/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('mobile layer precached, cache bumped', () => {
  assert.match(read('sw.js'), /couple-pwa-v68/);
  assert.match(read('sw.js'), /\.\/mobile\.css/);
  assert.ok(read('index.html').indexOf('mobile.css') > read('index.html').indexOf('luxe.css'));
});
