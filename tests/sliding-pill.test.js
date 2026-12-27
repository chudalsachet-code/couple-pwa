const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');
const ui = read('js/ui.js'), css = read('themes.css');

test('sliding pill groups cover nav, segmented, pickers, calendar', () => {
  for (const sel of ['.bottom-nav', '.cal-segmented', '.type-picker', '.cat-chips',
    '.ai-mode-switch', '.pay-person-strip', '.summary-strip', '.admin-tabs',
    '.theme-grid', '.bot-picker', '.cal-grid', '.yr-year', '.add-chooser',
    '.hx-chips', '.type-chips', '.company-chips', '.wx-days', '[data-slide-pill]'])
    assert.ok(ui.includes(`'${sel}'`), sel);
});

test('FLIP vars, stretch by distance, spring overshoot 420ms', () => {
  for (const v of ['--pill-from-x', '--pill-to-x', '--pill-from-w', '--pill-to-w', '--pill-stretch'])
    assert.ok(ui.includes(v) && css.includes(v), v);
  assert.match(ui, /Math\.min\(1\.45, 1 \+ dist \/ 260\)/);
  assert.match(css, /slide-pill-travel \.42s cubic-bezier\(\.34,1\.45,\.4,1\)/);
  assert.match(css, /45% \{[^}]*scaleX\(var\(--pill-stretch/);
});

test('observer watches class/aria/checked, resize, re-render memory', () => {
  assert.match(ui, /MutationObserver/);
  assert.match(ui, /attributeFilter: \['class', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-current', 'hidden'\]/);
  assert.match(ui, /pillMemory/);
  assert.match(ui, /addEventListener\('resize'/);
  assert.match(ui, /addEventListener\('change'/);
});

test('active backgrounds hand over to pill, colours are theme tokens', () => {
  assert.match(css, /\.bottom-nav\.has-slide-pill \.nav-item\.active/);
  assert.match(css, /\.slide-pill-accent \{ background: var\(--sun-terra-fill\)/);
  assert.match(css, /\.slide-pill-nav \{ background: var\(--nav-active-bg\)/);
  assert.match(css, /\.has-slide-pill > :not\(\.slide-pill\) \{[^}]*transition: color/);
});

test('reduced motion instant, cache v115', () => {
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.slide-pill-go \{ animation: none !important; \}/);
  assert.match(ui, /reducedMotion\(\) \|\| dist < 1/);
  assert.match(read('sw.js'), /couple-pwa-v115/);
});
