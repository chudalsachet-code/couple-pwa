'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('sunlit: warm-paper tokens, fonts, accents, dark espresso', () => {
  const css = read('sunlit.css');
  const html = read('index.html');
  for (const token of ['#F7F3EC', '#FFFDF8', '#3B2F2A', '#BC5230' /* terra, 4.5:1 accent text (audit-ui) */, '#6E8464', '#C99A2C', '#3E4A63', '#241B16'])
    assert.ok(css.includes(token), `missing sunlit token ${token}`);
  assert.match(css, /--sun-serif: "Fraunces"/);
  assert.match(css, /--sun-sans: "Inter"/);
  assert.match(html, /family=Fraunces[^"]*display=swap/);
  assert.match(html, /family=Inter/);
  // sunlit.css loads last so it wins over luxe/mobile
  assert.ok(html.indexOf('sunlit.css') > html.indexOf('mobile.css'));
  assert.ok(html.indexOf('mobile.css') > html.indexOf('ios.css'));
  // paper grain + corner wash, pointer-events none
  assert.match(css, /feTurbulence/);
  assert.match(css, /body::before \{[\s\S]*?pointer-events: none;/);
  // micro-labels
  assert.match(css, /letter-spacing: \.14em;/);
  assert.match(css, /text-transform: uppercase;/);
});

test('sunlit: transitions, reduced motion, iOS guardrails', () => {
  const css = read('sunlit.css');
  const html = read('index.html');
  assert.match(css, /@keyframes sun-rise/);
  assert.match(css, /animation: sun-rise \.5s var\(--sun-damped\) both;/);
  assert.match(css, /@keyframes sun-pulse/);
  assert.match(css, /backdrop-filter: blur\(8px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?animation: none;/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(css, /min-height: 100dvh;/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /input, select, textarea \{[\s\S]*?font-size: 16px;/);
  assert.match(css, /min-height: 44px;/);
});

test('sunlit automations: time-of-day, split preview, offline queued pill', () => {
  const ui = read('js/ui.js');
  const css = read('sunlit.css');
  assert.match(ui, /function applySunlit/);
  for (const cls of ['sun-morning', 'sun-day', 'sun-evening', 'sun-night', 'sun-summer', 'sun-winter'])
    assert.ok(ui.includes(cls) && css.includes(`.${cls}`), `missing ${cls}`);
  const exp = read('js/expenses.js');
  assert.match(exp, /id="expense-split-preview"/);
  assert.match(exp, /Each pays \$\{money\(amount \/ n\)\}/);
  assert.match(exp, /expense-payer-locked/); // paid by locked to signed-in user
  assert.match(exp, /classList\.add\('is-confirming'\)/);
  assert.match(read('js/app.js'), /Offline\$\{waiting\}/);
  assert.match(read('js/app.js'), /queued/);
});

test('sunlit: service worker shell + cache v97', () => {
  const sw = read('sw.js');
  assert.match(sw, /couple-pwa-v264/);
  assert.match(sw, /'\.\/sunlit\.css'/);
  assert.ok(fs.existsSync(path.join(root, 'sunlit.css')));
});
