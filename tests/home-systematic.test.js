'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');
const layer = () => { const css = read('themes.css'); return css.slice(css.indexOf('v184: systematic Home')); };

test('header date never clipped, safe-area padding', () => {
  const css = layer();
  assert.match(css, /\.app-header \{[^}]*height: auto;[^}]*overflow: visible;[^}]*padding-top: calc\(env\(safe-area-inset-top, 0px\) \+ var\(--space-3\)\)/);
  assert.match(css, /\.header-date \{[^}]*overflow: visible;[^}]*line-height: 1\.3/);
});

test('stats label row + value row same baseline, ~64px, amt not stretched', () => {
  const css = layer();
  assert.match(css, /\.hm-stats \{[^}]*min-height: calc\(var\(--space-5\) \* 3 \+ var\(--space-1\)\)/);
  assert.match(css, /\.hm-stat \{[^}]*grid-template-rows: var\(--space-4\) var\(--space-5\);[^}]*align-items: baseline/);
  assert.match(css, /\.hm-stat > span \{[^}]*height: var\(--space-4\)/);
  assert.match(css, /\.hm-stat strong \{[^}]*height: var\(--space-5\)/);
  assert.match(css, /\.hm-stat strong \.amt \{[^}]*display: inline; min-height: 0/);
});

test('week boxes 64 centred, quick actions 56, hero token padding', () => {
  const css = layer();
  assert.match(css, /\.hm-day \{[^}]*height: calc\(var\(--space-5\) \* 3 \+ var\(--space-1\)\);[^}]*align-content: center/);
  assert.match(css, /\.hm-actions \{[^}]*grid-auto-rows: calc\(var\(--space-5\) \* 2 \+ var\(--space-4\)\)/);
  assert.match(css, /\.hm-actions button \{[^}]*height: calc\(var\(--space-5\) \* 2 \+ var\(--space-4\)\)/);
  assert.match(css, /\.hm-hero \{ padding: var\(--card-pad\) !important; \}/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/);
});

test('SW v206', () => {
  assert.match(read('sw.js'), /couple-pwa-v206/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v206'/);
});
