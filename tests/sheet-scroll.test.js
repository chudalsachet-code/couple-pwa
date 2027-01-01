'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('v134 sheet scroll: tab-view transform cannot trap fixed sheets', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v131: form-sheet scroll fix'));
  assert.match(layer, /\.tab-view:has\(\.form-sheet\.is-open\)[^{]*\{[^}]*animation: none !important;[^}]*transform: none !important;/s);
  assert.match(layer, /body\.has-sheet \{ touch-action: auto !important; \}/);
  assert.match(layer, /touch-action: pan-y !important;[^}]*overflow-y: auto !important;[^}]*-webkit-overflow-scrolling: touch;[^}]*overscroll-behavior: contain;/s);
  assert.match(layer, /\.form-sheet\.is-open, \.edit-shift-form \{ z-index: 61; \}/);
  assert.match(layer, /body\.has-sheet \.bottom-nav \{ z-index: 30; \}/);
});

test('shift form Save footer sticks and sheet opens at top', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v131: form-sheet scroll fix'));
  assert.match(layer, /#shift-form \{\s*display: flex; flex-wrap: wrap;/);
  assert.match(layer, /#shift-form > \.full:last-child \{[^}]*position: sticky;[^}]*env\(safe-area-inset-bottom/s);
  assert.match(read('js/ui.js'), /if \(on && !wasOpen\) card\.scrollTop = 0;/);
  assert.match(read('sw.js'), /couple-pwa-v237/);
});
