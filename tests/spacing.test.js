'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const layer = () => {
  const css = read('themes.css');
  return css.slice(css.indexOf('v161: uniform spacing'));
};

test('spacing scale tokens defined once', () => {
  const css = layer();
  for (const t of ['--space-1: 4px', '--space-2: 8px', '--space-3: 12px',
    '--space-4: 16px', '--space-5: 20px', '--gap-card: var(--space-3)',
    '--gap-section: var(--section-gap)', '--page-pad: var(--space-4)'])
    assert.ok(css.includes(t), t);
});

test('page, sections, cards and heads share the scale', () => {
  const css = layer();
  assert.match(css, /\.tab-view \{[\s\S]*?padding-left: max\(var\(--page-pad\)/);
  assert.match(css, /margin-bottom: var\(--gap-section\)/);
  assert.match(css, /padding: var\(--card-pad\) !important/);
  assert.match(css, /\.hm-card-head, \.mini-head, \.page-heading[\s\S]*?gap: var\(--gap-card\);[\s\S]*?margin-bottom: var\(--space-3\)/);
});

test('grids, lists, rows, buttons, forms, sheets uniform', () => {
  const css = layer();
  assert.match(css, /\.hm-stats, \.hm-actions, \.dash-stats[\s\S]*?gap: var\(--gap-card\) !important/);
  assert.match(css, /\.hm-list, \.expense-list, \.food-list[\s\S]*?gap: var\(--space-2\)/);
  assert.match(css, /\.btn-primary[\s\S]*?padding-left: var\(--space-4\)/);
  assert.match(css, /\.expense-form-grid label[\s\S]*?gap: var\(--space-1\)/);
  assert.match(css, /\.form-sheet\.is-open[\s\S]*?padding: var\(--card-pad\)/);
  assert.match(css, /\.header-menu-item, \.theme-row \{ gap: var\(--gap-card\)/);
  assert.match(css, /\.cal-grid \{ gap: var\(--space-1\)/);
  // No hardcoded spacing in the layer body (tokens excluded)
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .filter(l => !/^\s*--/.test(l)).join('\n');
  assert.doesNotMatch(body, /(?:gap|padding|margin)[^:]*:\s*[^;]*[1-9]\d*px/);
});

test('SW v236', () => {
  assert.match(read('sw.js'), /couple-pwa-v236/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v236'/);
});
