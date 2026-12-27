const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');
const ui = read('js/ui.js'), css = read('themes.css'), app = read('js/app.js');

test('sliding pill groups cover nav, segmented, pickers, calendar', () => {
  for (const sel of ['.bottom-nav', '.cal-segmented', '.type-picker', '.cat-chips',
    '.ai-mode-switch', '.pay-person-strip', '.summary-strip', '.admin-tabs',
    '.theme-grid', '.bot-picker', '.cal-grid', '.yr-year', '.add-chooser',
    '.hx-chips', '.type-chips', '.company-chips', '.wx-days', '[data-slide-pill]'])
    assert.ok(ui.includes(`'${sel}'`), sel);
});

test('travel is transform/opacity only: WAAPI, no width/height animation', () => {
  assert.match(ui, /pill\.animate\(\[/);
  assert.match(ui, /translate3d\(\$\{prev\.x\}px/);
  assert.match(ui, /duration: 160/);
  assert.doesNotMatch(ui, /stretch/); assert.match(ui, /duration: 160/);
  assert.match(ui, /cubic-bezier\(\.34,1\.45,\.4,1\)/);
  assert.doesNotMatch(css, /slide-pill-travel/);
  assert.doesNotMatch(css, /will-change: transform, width/);
  assert.match(css, /\.slide-pill-go \{ will-change: transform; \}/);
  // size set once before travel, never in keyframes
  assert.ok(ui.indexOf("pill.style.width = w + 'px'") < ui.indexOf('pill.animate(['));
});

test('optimistic nav start on pointerdown from cached geometry', () => {
  assert.match(ui, /cacheNavGeometry/);
  assert.match(ui, /navGeomCache/);
  assert.match(ui, /addEventListener\('pointerdown'[\s\S]*?optimisticNav\(item\)/);
  assert.match(ui, /revertOptimisticNav/);
  assert.match(ui, /pillAnimating: \(\) => performance\.now\(\) < navPillMovingUntil/);
  // app defers heavy render until pill frames paint; rapid taps: latest wins
  assert.match(app, /pillAnimating\?\.\(\)/);
  assert.match(app, /requestAnimationFrame\(\(\) => requestAnimationFrame\(r\)\)/);
  assert.match(app, /seq !== switchSeq/);
});

test('interruptible retarget from current visual position', () => {
  assert.match(ui, /running\.playState === 'running'/);
  assert.match(ui, /pill\.getBoundingClientRect\(\)/);
  assert.match(ui, /running\.cancel\(\)/);
});

test('observer rescans only touched groups, resize recaches', () => {
  assert.match(ui, /groupsTouchedBy/);
  assert.match(ui, /refreshSlidePills\(true, touched\)/);
  assert.match(ui, /attributeFilter: \['class', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-current', 'hidden'\]/);
  assert.match(ui, /addEventListener\('resize', onPillResize\)/);
  assert.doesNotMatch(ui, /document\.addEventListener\('click', \(\) => refreshSlidePills/);
});

test('nav layer, lighter static blur, icon/label 240ms', () => {
  assert.match(css, /\.bottom-nav \{ transform: translateZ\(0\); \}/);
  assert.match(css, /:root \.bottom-nav \{\n  backdrop-filter: blur\(12px\)/);
  assert.match(css, /\.bottom-nav \.nav-item \.nav-ico \{\n  transition: transform \.24s/);
  assert.match(read('desktop.css'), /transform: translateZ\(0\); width: var\(--desk-side\)/);
});

test('active backgrounds hand over to pill, colours are theme tokens', () => {
  assert.match(css, /\.bottom-nav\.has-slide-pill \.nav-item\.active/);
  assert.match(css, /\.slide-pill-accent \{ background: var\(--sun-terra-fill\)/);
  assert.match(css, /\.slide-pill-nav \{ background: var\(--nav-active-bg\)/);
  assert.match(css, /.has-slide-pill > :not\(\.slide-pill\) \{[^}]*transition: color/);
});

test('reduced motion instant, cache v134', () => {
  assert.match(css, /prefers-reduced-motion: reduce\) \{\n  \.slide-pill-go \{ will-change: auto; \}/);
  assert.match(ui, /reducedMotion\(\) \|\| dist < 1/);
  assert.match(read('sw.js'), /couple-pwa-v135/);
});
