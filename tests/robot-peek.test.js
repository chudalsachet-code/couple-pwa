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
  for (const name of ['Pearl', 'Buddy', 'Nova', 'Onyx'])
    assert.ok(js.includes(`name: '${name}'`), `missing name ${name}`);
  // Distinct structures
  assert.match(js, /robot1Svg/);                        // Pearl glossy claw robot
  assert.match(js, /pearlShell/); assert.match(js, /pearlClawHand/);
  assert.match(js, /robot-peek-2/);                     // Buddy user-supplied peek
  assert.match(js, /ROBOT2_IMG = 'data:image\/png;base64,/); // Buddy PNG cutout, embedded
  assert.match(js, /nova-visor/); assert.match(js, /nova-antennae/); assert.match(js, /nova-ears/); assert.match(js, /is-robot3-nova/); // Nova flying robot
  assert.match(js, /onyx-eye/); assert.match(js, /onyx-claw-hand/); assert.match(js, /is-robot4-onyx/); // Onyx black dome
  // Distinct colour families + matching hands
  for (const hex of ['#11161c', '#a8c8f0'])
    assert.ok(js.includes(hex), `missing colour ${hex}`);
  assert.match(js, /nova-eye/);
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

test('tap opens chat, show-hide works; only Nova/Onyx draggable', () => {
  const js = read('js/widget.js');
  assert.doesNotMatch(js, /bot-float/);
  assert.match(js, /const DRAGGABLE = \{ mint: 'any', sunny: 'right' \}/);
  assert.match(js, /place: applyPos/);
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
  assert.match(read('sw.js'), /couple-pwa-v85/);
});

test('robot 2 Buddy: PNG cutout above menu bar, right corner, 5s lean', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  const html = read('index.html');
  assert.match(html, /<aside id="robot-peek-2" class="robot-peek-2" aria-label="Friendly peeking robot" data-robot-peek="2" hidden><\/aside>/);
  assert.match(js, /class="robot-peek-2__hit" aria-label="Say hi to robot"/);
  // User photo cutout, flipped to peek from the right edge
  assert.match(js, /<img class="robot-peek-2__img" src="\$\{ROBOT2_IMG\}" alt="" width="104" height="132" draggable="false">/);
  assert.match(js, /function robot2Img\(\)/);
  assert.doesNotMatch(js, /robot2Svg|buddyRingEye|buddyFinger|assets\/robot2\.png/);
  // PNG embedded as base64 data URI (binary push rejected; widget.js precached)
  const m = js.match(/const ROBOT2_IMG = 'data:image\/png;base64,([A-Za-z0-9+/=]+)';/);
  assert.ok(m, 'ROBOT2_IMG data URI present');
  const png = Buffer.from(m[1], 'base64');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.ok(png.length > 5 * 1024 && png.length < 120 * 1024, `robot2 png ${png.length} bytes`);
  assert.doesNotMatch(read('sw.js'), /robot2\.png/); // no separate precache entry needed
  // Default + one-time migration to Pearl; picker choice respected after
  assert.match(js, /read\('style_v3'\)/);
  assert.match(js, /write\('style_v3', 'classic'\)/);
  assert.match(js, /peek2\.hidden = isHidden\(\) \|\| style\(\) !== 'violet'/);
  assert.match(css, /\.ai-widget-root\.is-open \.robot-peek-2/);
  assert.match(css, /\.is-robot2-edge \.ai-widget-launcher \{ display: none !important; \}/);
  assert.match(read('js/app.js'), /closest\('#robot-peek-2'\)/);
  // Geometry: right:0, just above nav, z-31, lean-in beat
  assert.match(css, /--bottom-nav-height: 64px/);
  assert.match(css, /\.robot-peek-2 \{[\s\S]*?right: 0;[\s\S]*?bottom: calc\(var\(--bottom-nav-height, 64px\) \+ env\(safe-area-inset-bottom, 0px\) - 4px\);[\s\S]*?z-index: 31;[\s\S]*?pointer-events: none;[\s\S]*?transform: translate3d\(14px, 0, 0\);[\s\S]*?animation: botPeekIdle 5s ease-in-out infinite;/);
  assert.match(css, /\.robot-peek-2__hit \{[\s\S]*?pointer-events: auto;/);
  assert.match(css, /\.robot-peek-2__img \{[\s\S]*?width: 104px;/);
  assert.match(css, /@keyframes botPeekIdle \{[\s\S]*?translate3d\(14px, 0, 0\)[\s\S]*?translate3d\(5px, -2px, 0\)/);
  assert.match(css, /\.bot-paused \.robot-peek-2 \{ animation-play-state: paused; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.robot-peek-2 \{[\s\S]*?animation: none;/);
  assert.match(css, /\.bot-picker \.robot-peek-2__img \{ width: 52px/);
});

test('robot 1 Pearl: glossy white head, black domed eyes, claw hands on bar', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  assert.match(js, /classic: \{ name: 'Pearl', hands: '#11161c' \}/);
  assert.match(js, /function robot1Svg\(suffix = '', picker = false\)/);
  assert.match(js, /viewBox="0 0 180 \$\{picker \? 176 : 158\}"/);
  for (const id of ['pearlShell', 'pearlRim', 'pearlEye', 'pearlEar', 'pearlNeck', 'pearlClaw', 'pearlAO', 'pearlGlow', 'pearlSoft', 'pearlHeadClip'])
    assert.ok(js.includes(`id="${id}\${s}"`), `pearl def ${id} with suffix`);
  assert.match(js, /robot1Svg\('Picker', true\)/);
  assert.match(js, /robot1Svg\(''\)/);
  // Huge black domed eyes, cyan crescent, orange reflections, tiny mouth
  assert.match(js, /pearlEye\(59, -1, s\)/); assert.match(js, /pearlEye\(121, 1, s\)/);
  assert.match(js, /stroke="#63ecff"/); assert.match(js, /fill="#ff9f1c"/);
  assert.match(js, /class="pearl-mouth" d="M-7 0 H7"/);
  assert.match(js, /class="pearl-neck"/); assert.match(js, /class="pearl-seams"/);
  assert.doesNotMatch(js, /class="pearl-eye"[^>]*transform=/);
  assert.doesNotMatch(js, /class="pearl-mouth"[^>]*transform=/);
  // Detailed claw hands in the hands layer, aligned with the head
  assert.match(js, /bot-hands-pearl/);
  assert.match(js, /pearlClawHand\(32, 'Hands'\)/);
  assert.match(js, /pearlClawHand\(148, 'Hands'\)/);
  assert.match(js, /is-robot1-pearl/);
  // Bigger right-corner sizing, hands over bar top, pointer-events none
  assert.match(css, /\.is-robot1-pearl \.ai-widget-launcher \{[\s\S]*?width: 50px; height: 48px/);
  assert.match(css, /\.is-robot1-pearl \.bot-hands \{[\s\S]*?bottom: calc\(var\(--bot-nav-top\) - 10px\);[\s\S]*?width: 50px; height: 17px/);
  assert.match(css, /\.bot-hands \{[^}]*z-index: 31; pointer-events: none/);
  // Blink + mouth on 5s beat, pause + reduced-motion
  assert.match(css, /\.ai-bot-classic \.pearl-eye \{[\s\S]*?animation: botBlink 5s ease-in-out infinite/);
  assert.match(css, /@keyframes pearlMouth/);
  assert.match(css, /\.bot-paused \.pearl-eye/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.pearl-eye/);
});

test('nova 30% smaller + onyx black dome gripping bar + 2s long-press edge drag', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  // Nova 72x92 -> 50x64, touch-action none for drag
  assert.match(css, /\.is-robot3-nova \.ai-widget-launcher \{[\s\S]*?width: 50px; height: 64px[\s\S]*?touch-action: none/);
  // Onyx artwork + placement: glossy black oval dome, seam, ear discs,
  // bright red evil eyes, claw fingers gripping the bar's top edge
  assert.match(js, /sunny: \{ name: 'Onyx', hands: '#11161c' \}/);
  assert.match(js, /function robot4Svg\(suffix = '', picker = false\)/);
  assert.match(js, /viewBox="0 0 184 \$\{picker \? 164 : 132\}"/);
  for (const id of ['onyxShell', 'onyxEar', 'onyxEye', 'onyxClaw', 'onyxAO', 'onyxGlow', 'onyxSoft', 'onyxHeadClip'])
    assert.ok(js.includes(`id="${id}\${s}"`), `onyx def ${id}`);
  assert.match(js, /robot4Svg\('Picker', true\)/); assert.match(js, /robot4Svg\(''\)/);
  assert.match(js, /class="onyx-ears"/); assert.match(js, /class="onyx-seam"/); assert.match(js, /class="onyx-neck"/);
  assert.match(js, /onyxEye\(62, s\)/); assert.match(js, /onyxEye\(122, s\)/);
  assert.match(js, /class="onyx-eye"/); assert.match(js, /class="onyx-eye-glow"/); assert.match(js, /#ff1020/); assert.match(js, /#d90429/);
  assert.match(js, /bot-hands-onyx/); assert.match(js, /onyxClawHand\(42, 'Hands'\)/); assert.match(js, /onyxClawHand\(142, 'Hands'\)/);
  assert.doesNotMatch(js, /class="onyx-eye"[^>]*transform=/);
  assert.doesNotMatch(js, /atlas/i);
  assert.match(css, /\.is-robot4-onyx \.ai-widget-launcher \{[\s\S]*?width: 92px; height: 66px[\s\S]*?touch-action: none/);
  assert.match(css, /\.is-robot4-onyx \.bot-hands \{[\s\S]*?bottom: calc\(var\(--bot-nav-top\) - 12px\);[\s\S]*?width: 92px; height: 18px/);
  assert.match(css, /\.ai-bot-sunny \.onyx-eye \{[\s\S]*?animation: botBlink 5s ease-in-out infinite/);
  assert.match(css, /@keyframes onyxGlow/);
  assert.match(css, /\.bot-paused \.onyx-eye/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{[\s\S]*?\.onyx-eye/);
  assert.match(js, /function placeHands\(\)/); // claws follow Onyx drag
  assert.match(css, /\.is-dragging \.ai-widget-launcher-icon/);
  // Drag behaviour wiring
  assert.match(js, /const HOLD_MS = 2000;/);
  assert.match(js, /Math\.hypot\(e\.clientX - startX, e\.clientY - startY\) > 10/);
  assert.match(js, /navigator\.vibrate\?\.\(30\)/);
  assert.match(js, /setPointerCapture/);
  assert.match(js, /suppressClickUntil = Date\.now\(\) \+ 400/);
  assert.match(js, /write\('pos_mint_v1'/); assert.match(js, /write\('pos_sunny_v1'/);
  assert.match(js, /contextmenu/);
  // Pure helpers, actually executed
  const m = js.match(/\/\* drag-helpers:start \*\/([\s\S]*?)\/\* drag-helpers:end \*\//);
  assert.ok(m, 'drag helpers block');
  const { HOLD_MS, clampPos, snapEdge, clampRightY } =
    new Function(`${m[1]}; return { HOLD_MS, clampPos, snapEdge, clampRightY };`)();
  assert.equal(HOLD_MS, 2000);
  assert.deepEqual(clampPos(-50, 9999, 50, 64, 390, 746), { x: 4, y: 678 });
  assert.deepEqual(snapEdge(10, 400, 50, 64, 390, 746), { edge: 'left', x: 4, y: 400 });
  assert.deepEqual(snapEdge(200, 20, 50, 64, 390, 746), { edge: 'top', x: 200, y: 8 });
  assert.deepEqual(snapEdge(330, 400, 50, 64, 390, 746), { edge: 'right', x: 336, y: 400 });
  assert.deepEqual(snapEdge(200, 700, 50, 64, 390, 746), { edge: 'bottom', x: 200, y: 678 });
  assert.equal(clampRightY(-100, 128, 746), 8);
  assert.equal(clampRightY(9999, 128, 746), 614);
  assert.equal(clampRightY(300, 128, 746), 300);
});
