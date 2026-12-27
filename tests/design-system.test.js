'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const layer = () => {
  const css = read('themes.css');
  return css.slice(css.indexOf('v134: one design system'), css.indexOf('v174: Adaptive'));
};

test('v134 design tokens defined once, derived from theme', () => {
  const css = layer();
  for (const t of ['--radius-card: var(--radius', '--radius-hero:', '--radius-control:',
    '--radius-chip: 999px', '--card-pad: 16px', '--section-gap: 14px',
    '--shadow-card: var(--sun-shadow)', '--border-card: 1px solid var(--sun-line)',
    '--font-h: 17px', '--font-body: 15px', '--font-small: 13px', '--font-label: 12px',
    '--btn-h: 48px', '--btn-h-2: 44px', '--chip-h: 40px', '--input-h: 48px',
    '--icon-chip: 40px']) assert.ok(css.includes(t), t);
});

test('cards/heroes/rows/buttons/inputs/chips all use tokens', () => {
  const css = layer();
  assert.match(css, /\.bill-card,[\s\S]*?border-radius: var\(--radius-card\) !important/);
  assert.match(css, /\.hm-hero, \.expense-hero, \.money-hero, \.pay-hero-card/);
  assert.match(css, /border-radius: var\(--radius-hero\) !important/);
  assert.match(css, /padding: var\(--card-pad\) !important/);
  assert.match(css, /\.btn-primary[\s\S]*?min-height: var\(--btn-h\)/);
  assert.match(css, /\.btn-ghost[\s\S]*?min-height: var\(--btn-h-2\)/);
  assert.match(css, /\.cat-chip[\s\S]*?min-height: var\(--chip-h\)/);
  assert.match(css, /select, textarea \{[\s\S]*?min-height: var\(--input-h\) !important/);
  assert.match(css, /\.expense-row-icon[\s\S]*?width: var\(--icon-chip\)/);
  assert.match(css, /\.header-menu-item, \.theme-row \{ min-height: var\(--btn-h\)/);
  // No hardcoded radius/padding/shadow/font in the unification layer
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .filter(l => !/^\s*--/.test(l)).join('\n');
  assert.doesNotMatch(body, /border-radius:\s*\d+px/);
  assert.doesNotMatch(body, /box-shadow:\s*0/);
  assert.doesNotMatch(body, /#[0-9a-f]{3,8}\b/i);
});

test('preserved: company colour, weekend/holiday, calendar, privacy, 0.1s', () => {
  const css = read('themes.css');
  assert.match(css, /--company/);
  assert.match(css, /legend-weekend/);
  assert.match(css, /legend-holiday/);
  assert.match(css, /\.amt \{/);
  assert.match(read('js/ui.js'), /duration: 160/);
  assert.doesNotMatch(layer(), /\.cal-day|\.yr-day|\.ai-bot|\.bottom-nav/);
});

test('ai.css uses same tokens, AI selectors only', () => {
  const ai = read('ai.css');
  assert.match(ai, /\.ai-widget-panel \{ border-radius: var\(--radius-hero/);
  assert.match(ai, /\.ai-msg[^{]*\{ border-radius: var\(--radius-card/);
  assert.match(ai, /min-height: var\(--input-h/);
});

test('SW v142', () => {
  assert.match(read('sw.js'), /couple-pwa-v183/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v183'/);
});
