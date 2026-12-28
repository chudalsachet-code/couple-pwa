const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const themes = fs.readFileSync(path.join(root, 'themes.css'), 'utf8');
const desktop = fs.readFileSync(path.join(root, 'desktop.css'), 'utf8');
const layer = themes.slice(themes.indexOf('More menu polish (v120'));

test('more menu: desktop 320px anchored under ... button, capped height, no scrollbar', () => {
  assert.match(desktop, /\.header-more-popover \{\s*\n?\s*position: absolute; top: calc\(100% \+ 8px\); right: 0; left: auto;\s*\n?\s*width: 320px;/);
  assert.match(desktop, /max-height: calc\(100dvh - 110px\)/);
  assert.doesNotMatch(desktop, /width: min\(380px/);
  assert.match(layer, /scrollbar-width: none/);
  assert.match(layer, /@media \(max-width: 620px\)[\s\S]*?width: calc\(100dvw - 24px\)/);
});

test('more menu: compact 48px rows, subtle dividers, alerts inline status', () => {
  assert.match(layer, /height: 48px; min-height: 48px; max-height: 48px/);
  assert.match(layer, /border-bottom: 1px solid color-mix\(in srgb, var\(--text\) 8%, transparent\)/);
  assert.match(layer, /\.push-toggle \.push-toggle-copy \{\s*\n?\s*display: flex; flex-direction: row;/);
  assert.match(layer, /\.logout-control \{ color: var\(--danger\) !important; background: transparent !important; \}/);
});

test('more menu: toggle off track visible grey + border, on is accent', () => {
  assert.match(layer, /background: color-mix\(in srgb, var\(--text\) 24%, var\(--sun-card\)\) !important;\s*\n?\s*border: 1px solid color-mix\(in srgb, var\(--text\) 32%, transparent\) !important;/);
  assert.match(layer, /:checked[\s\S]*?background: var\(--accent-fill\) !important;/);
  // elastic physics preserved
  assert.match(themes, /cubic-bezier\(\.34,1\.8,\.4,1\)/);
});

test('more menu: robot section theme surface, 4 small 72px cells, bigger previews', () => {
  assert.match(layer, /\.bot-settings \{[\s\S]*?background: var\(--sun-recess\);/);
  assert.doesNotMatch(layer, /luxe-gold|luxe-emerald|radial-gradient/);
  assert.match(layer, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(layer, /height: 72px; min-height: 72px; max-height: 72px/);
  assert.match(layer, /\.ai-bot-classic \{ width: 40px;/);
  assert.match(layer, /\.bot-hint \{[\s\S]*?font-size: 11px;/);
});

test('more menu v177: small width mobile, compact rows, picker fits, no x-scroll', () => {
  const v177 = themes.slice(themes.indexOf('v177: More menu small width'));
  assert.match(v177, /width: min\(300px, 82vw\); max-width: 82vw/);
  assert.match(v177, /right: 0; left: auto/);
  assert.match(v177, /overflow-x: hidden/);
  assert.match(v177, /min-height: 46px; height: 46px/);
  assert.match(v177, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(v177, /text-overflow: ellipsis/);
  assert.doesNotMatch(desktop, /header-more-popover \{ width: 360px/);
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /couple-pwa-v222/);
});
