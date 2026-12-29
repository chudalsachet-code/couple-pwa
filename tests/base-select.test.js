'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');

test('base-select is desktop-only and @supports-guarded', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v170: base-select'));
  // Desktop gate wraps the supports guard, in that order.
  const mediaAt = layer.indexOf('@media (min-width: 900px)');
  const supportsAt = layer.indexOf('@supports (appearance: base-select)');
  assert.ok(mediaAt > 0 && supportsAt > mediaAt, 'guard nesting');
  // Every base-select declaration in the app sits inside that guard,
  // so iPhone keeps the native picker untouched.
  const guardAt = css.indexOf('@supports (appearance: base-select)');
  for (const m of css.matchAll(/appearance:\s*base-select/g))
    assert.ok(m.index > guardAt, 'base-select outside guard');
  for (const f of ['styles.css', 'pay.css', 'ai.css', 'ui-refresh.css',
    'theme.css', 'ios.css', 'mobile.css', 'sunlit.css', 'desktop.css'])
    assert.doesNotMatch(read(f), /base-select|::picker/, f);
});

test('picker and options use theme tokens, 44px rows', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v170: base-select'), css.indexOf('v171:'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(layer, /select::picker\(select\)/);
  assert.match(layer, /select option \{[^}]*min-height: 44px;/);
  assert.match(layer, /select option:checked \{[^}]*var\(--sun-terra-fill\)/);
  assert.match(layer, /select option::checkmark/);
  assert.match(layer, /border-radius: var\(--radius-card\)/);
  assert.match(layer, /box-shadow: var\(--shadow-hero\)/);
  assert.match(layer, /background: var\(--sun-card\)/);
  // No hardcoded colours: every palette light/dark must match.
  assert.doesNotMatch(layer, /#[0-9a-fA-F]{3,8}\b/);
  assert.match(layer, /prefers-reduced-motion/);
});

test('SW v232', () => {
  assert.match(read('sw.js'), /couple-pwa-v232/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v232'/);
});
