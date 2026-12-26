'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('four robots: different names, structures and colours, same saved ids', () => {
  const js = read('js/widget.js');
  for (const id of ['classic', 'violet', 'mint', 'sunny'])
    assert.match(js, new RegExp(`${id}: \\{ name:`), `missing style ${id}`);
  for (const name of ['Mint', 'Peach', 'Sky', 'Sunny'])
    assert.ok(js.includes(`name: '${name}'`), `missing name ${name}`);
  // Distinct structures
  assert.match(js, /antenna ball|M50 18V9/);          // Mint antenna
  assert.match(js, /cat ears|M24 34L18 12/);           // Peach cat ears
  assert.match(js, /star antenna|M50 0l2\.2/);         // Sky star
  assert.match(js, /bear ears|cx="24" cy="26" r="12"/); // Sunny bear ears
  // Distinct colour families + matching hands
  for (const hex of ['#8fd8bd', '#ffb59d', '#a8c8f0', '#f2c14e'])
    assert.ok(js.includes(hex), `missing colour ${hex}`);
  // Every robot: blush both cheeks + smile + eyes
  assert.match(js, /bot-blush[^>]*opacity="\.55"/);
  assert.ok((js.match(/\$\{blush\}/g) || []).length >= 4, 'all four robots blush');
  assert.ok((js.match(/bot-eyes/g) || []).length >= 1);
  assert.match(js, /handsSvg/);
});

test('layering: robot behind nav, hands on top edge, panel above all', () => {
  const css = read('mobile.css');
  assert.match(css, /\.ai-widget-root \{[^}]*display: contents; z-index: auto; pointer-events: none/);
  assert.match(css, /\.ai-widget-root \.ai-widget-launcher \{[^}]*z-index: 29/);
  assert.match(css, /\.bot-hands \{[^}]*z-index: 31; pointer-events: none/);
  assert.match(css, /\.ai-widget-root \.ai-widget-panel \{ z-index: 32; pointer-events: auto/);
  // Nav itself is z-30 (styles.css / ios.css)
  assert.match(read('ios.css'), /\.bottom-nav[^{]*\{[^}]*z-index:30/);
  // Safe-area aware nav-top alignment, hands straddling the top edge
  assert.match(css, /--bot-nav-top: calc\(64px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(css, /\.bot-hands \{[^}]*bottom: calc\(var\(--bot-nav-top\) - 8px\)/);
  assert.match(css, /\.ai-widget-launcher \{[^}]*bottom: calc\(var\(--bot-nav-top\) - 16px\)/);
  assert.match(css, /right: max\(12px, env\(safe-area-inset-right, 0px\)\)/);
  // Hands element mounted in index.html
  assert.match(read('index.html'), /id="ai-widget-hands" class="bot-hands"/);
});

test('blink every 5s, pauses when hidden, reduced-motion respected', () => {
  const css = read('mobile.css');
  assert.match(css, /animation: bot-blink-5 5s infinite/);
  assert.match(css, /@keyframes bot-blink-5 \{[\s\S]*?scaleY\(\.08\)/);
  assert.match(css, /\.ai-widget-root\.bot-paused \.bot-eyes \{ animation-play-state: paused; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.bot-eyes[^{]*\{ animation: none !important/);
  const js = read('js/widget.js');
  assert.match(js, /visibilitychange/);
  assert.match(js, /document\.hidden/);
  assert.match(js, /bot-paused/);
});

test('static robot: no float/bob/bounce/drag, tap opens chat, show-hide works', () => {
  const js = read('js/widget.js');
  assert.doesNotMatch(js, /bot-float|bindHold|pointermove|is-dragging|HOLD_MS/);
  assert.match(js, /place: \(\) => \{\}/);
  assert.match(js, /addEventListener\('click', \(\) => window\.AIWidget\?\.open\?\.\(\)\)/);
  assert.match(js, /data-bot-toggle/);
  assert.match(js, /hidden_v1/);
  const css = read('mobile.css');
  assert.doesNotMatch(css, /bot-peek-bob|@keyframes bot-float/);
  assert.match(css, /\.ai-bot, \.ai-bot \*, \.ai-widget-launcher\.is-waving \.ai-bot \* \{ animation: none; \}/);
  // Hands hide with chat open / widget hidden
  assert.match(css, /\.ai-widget-root\.is-open \.bot-hands/);
  assert.match(css, /\.ai-widget-root\.is-bot-hidden \.bot-hands/);
});

test('no 3D overhead in widget; cache bumped', () => {
  const js = read('js/widget.js');
  assert.doesNotMatch(js, /three|GLTF|\.glb/i);
  assert.match(read('sw.js'), /couple-pwa-v70/);
});
