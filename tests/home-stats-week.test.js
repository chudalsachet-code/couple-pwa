'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');

test('home stats one combined card, aligned columns, compact week', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v167: Home stats'));
  assert.match(layer, /\.hm-stats \{[^}]*gap: 0 !important; min-height: 64px/);
  assert.match(layer, /nth-child\(2\)[^}]*text-align: center[^}]*border-left/);
  assert.match(layer, /hm-stat:last-child[^}]*text-align: right[^}]*border-left/);
  assert.match(layer, /\.hm-day \{[^}]*height: 52px; min-height: 52px/);
  assert.match(layer, /hm-day-dots \{ position: absolute; top: -11px/);
  assert.match(read('sw.js'), /couple-pwa-v238/);
});
