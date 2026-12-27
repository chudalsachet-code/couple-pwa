'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const read = f => fs.readFileSync(f, 'utf8');

test('text-box trim is progressive: only inside @supports', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v168: text-box trim'), css.indexOf('v170: base-select'));
  assert.match(layer, /@supports \(text-box: trim-both cap alphabetic\) \{/);
  // Every trim declaration in the whole app sits inside that guard.
  const guardAt = css.indexOf('@supports (text-box: trim-both cap alphabetic)');
  assert.ok(guardAt > 0);
  for (const m of css.matchAll(/text-box:\s*trim-both/g))
    assert.ok(m.index > guardAt, 'trim outside @supports guard');
  for (const f of ['styles.css', 'pay.css', 'ai.css', 'ui-refresh.css',
    'theme.css', 'ios.css', 'mobile.css', 'sunlit.css', 'desktop.css'])
    assert.doesNotMatch(read(f), /text-box/, f);
});

test('trim covers single-line headings, labels, buttons, stat values', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v168: text-box trim'), css.indexOf('v170: base-select'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  for (const sel of ['.tab-view h2', '.tab-view h3', '.pay-card-title',
    '.eyebrow', '.stat-label', '.field-label', '.hm-stat span',
    '.btn-primary', '.btn-ghost', '.cat-chip', '.bill-badge',
    '.hm-stat strong', '.dash-tile strong', '.stat-value',
    '.pay-hero-amount'])
    assert.ok(layer.includes(sel), sel);
  assert.match(layer, /text-box: trim-both cap alphabetic;/);
});

test('trim excludes body text, form fields and calendar dates', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v168: text-box trim'), css.indexOf('v170: base-select'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(layer, /(^|[\s,])p\s*[,{]/);
  assert.doesNotMatch(layer, /input|select|textarea/);
  assert.doesNotMatch(layer, /\.cal-day|\.cal-grid|\.yr-day|\.ad-num|\.hm-day|\.nav-item/);
  assert.doesNotMatch(layer, /body\s*[,{]/);
});

test('compensation keeps the spacing scale', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v168: text-box trim'), css.indexOf('v170: base-select'));
  // Stat label-to-value gap steps up one token; card height stays fixed.
  assert.match(layer, /\.home-page \.hm-stat \{ gap: var\(--space-2\); \}/);
  assert.doesNotMatch(layer.replace(/\/\*[\s\S]*?\*\//g, ''),
    /(?:gap|padding|margin)[^:]*:\s*[^;]*[1-9]\d*px/);
});

test('SW v181', () => {
  assert.match(read('sw.js'), /couple-pwa-v181/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v181'/);
});
