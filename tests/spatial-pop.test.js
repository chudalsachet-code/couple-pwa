const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ui = read('js/ui.js');
const css = read('themes.css');
const layer = css.slice(css.indexOf('Spatial-origin pop-outs'), css.indexOf('Input-mistake shake'));

test('spatial pop: trigger captured on pointerdown and click', () => {
  assert.match(ui, /addEventListener\('pointerdown', captureTrigger, true\)/);
  assert.match(ui, /addEventListener\('click', captureTrigger, true\)/);
  assert.match(ui, /closest\('button, summary, a, \[role="button"\], \.cal-day, label'\)/);
  assert.match(ui, /lastTrigger = \{ el, rect, at: Date\.now\(\) \}/);
});

test('spatial pop: every menu/sheet/popover panel is covered', () => {
  for (const sel of ['.form-sheet.is-open', '.edit-shift-form', '.ui-confirm', '.theme-sheet',
    '.patro-picker', '.time-modal', '.roster-date-popover', '.header-more-popover',
    '.cal-menu-list', '.ai-widget-panel']) assert.ok(ui.includes(sel), sel);
  assert.match(ui, /new MutationObserver/);
  assert.match(ui, /attributeFilter: \['class', 'hidden', 'open', 'data-weather'\]/);
});

test('spatial pop: origin vars computed from trigger, clamped, fallback bottom-centre', () => {
  assert.match(ui, /--pop-ox/); assert.match(ui, /--pop-oy/);
  assert.match(ui, /--pop-dx/); assert.match(ui, /--pop-dy/);
  assert.match(ui, /clamp\(\(\(cx - pr\.left\) \/ pr\.width\) \* 100, -25, 125\)/);
  assert.match(ui, /let ox = 50, oy = 100/); // fallback
  assert.match(ui, /void panel\.offsetWidth/); // recalculated/restarted each open
});

test('spatial pop: slo-mo spring grow with overshoot in CSS', () => {
  assert.match(layer, /animation: spatial-pop-in \.52s cubic-bezier\(\.22,1\.35,\.36,1\) both/);
  assert.match(layer, /scale\(\.55\)/);
  assert.match(layer, /70% \{[^}]*scale\(1\.02\)/);
  assert.match(layer, /100% \{[^}]*scale\(1\)/);
  assert.match(layer, /transform-origin: var\(--pop-ox, 50%\) var\(--pop-oy, 100%\)/);
  assert.doesNotMatch(layer, /blur\(/);
});

test('spatial pop: close shrinks back toward same button ~300ms', () => {
  assert.match(layer, /animation: spatial-pop-out \.3s/);
  assert.match(ui, /function spatialClose\(node, done\)/);
  assert.match(ui, /setTimeout\(\(\) => done\?\.\(\), 300\)/);
  // UI-managed panels use it
  assert.match(ui, /spatialClose\(back, \(\) => back\.remove\(\)\)/);
  assert.match(ui, /card\.classList\.add\('spatial-closing'\)/);
  // details menus (More / calendar ...) shrink into their summary
  assert.match(ui, /details\.header-more-menu > summary, details\.cal-menu > summary/);
  // other panels wired too
  assert.match(read('js/roster.js'), /spatialClose\(element/);
  assert.match(read('js/account.js'), /spatialClose\(overlay/);
  assert.match(read('js/app.js'), /spatialClose\(panel/);
});

test('spatial pop: reduced motion instant, panels not clipped, SW v142', () => {
  const rm = layer.slice(layer.indexOf('prefers-reduced-motion'));
  assert.match(rm, /animation: none !important; transform: none/);
  assert.match(ui, /reducedMotion\(\)/);
  assert.match(layer, /overflow: visible/);
  assert.match(read('sw.js'), /couple-pwa-v227/);
});

test('spatial pop: observer cannot loop on its own class writes (Add transaction freeze)', () => {
  // popFrom writes spatial-pop on the panel; the observer must only react
  // to a closed->open transition, dedupe per batch, and popFrom must
  // refuse to re-pop an already-popping panel.
  assert.match(ui, /panel\.classList\.contains\('spatial-pop'\)\) return/);
  assert.match(ui, /attributeOldValue: true/);
  assert.match(ui, /const wasOpen = \(m\.oldValue \|\| ''\)\.split/);
  assert.match(ui, /if \(isOpen && !wasOpen\) popIfPanel\(m\.target, seen\)/);
  assert.match(ui, /const seen = new Set\(\)/);
  assert.doesNotMatch(ui, /attributeName === 'class' && m\.target\.classList\?\.contains\('is-open'\)\) popIfPanel/);
  // Sheet scrim starts hidden and close cleans pop classes so reopen works.
  assert.match(ui, /scrim\.hidden = true;/);
  assert.match(ui, /if \(!on\) card\.classList\.remove\('spatial-pop', 'spatial-closing'\)/);
});

test('v222: every popup/expand grows from tapped object, rubber-band vertical only', () => {
  for (const sel of ['.rd-sheet', '.cal-picker', '.rd-undo', '.life-body', '.mini-actions', '#loan-body'])
    assert.ok(ui.includes(sel), sel);
  assert.match(ui, /lifeToggle !== sec/); // only tapped section grows
  assert.match(read('js/redesign.js'), /spatialClose\(d/);
  assert.match(read('js/premium.js'), /spatialClose\(d/);
  assert.match(read('js/app.js'), /switchAuthMode\(sw\.dataset\.authSwitch, sw\)/);
  assert.match(read('styles.css'), /auth-panel\.is-entering \{[^}]*scale\(\.92\)[^}]*--pop-ox/);
  assert.doesNotMatch(read('redesign.css'), /rd-sheet\{[^}]*translateX\(-50%\)/);
  const th = read('themes.css');
  assert.match(th, /overscroll-behavior-x: none; overscroll-behavior-y: auto/);
  assert.match(th, /\.rd-sheet[^{]*\{[^}]*overscroll-behavior-y: contain; touch-action: pan-y/);
  assert.match(read('sw.js'), /couple-pwa-v227/);
});
test('v222 masked reveal wipe + weather wipe, reduced motion instant', () => {
  const th = read('themes.css');
  assert.match(th, /clip-path: circle\(0% at var\(--pop-ox/);
  assert.match(th, /99% \{ clip-path: circle\(150%/);
  assert.match(th, /@keyframes wx-wipe/);
  assert.match(th, /prefers-reduced-motion: reduce\) \{ \.wx\.wx-wipe \{ animation: none/);
  assert.match(ui, /data-weather/); assert.match(ui, /lastWxMood/);
});
