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
  for (const name of ['Pearl', 'Bubbles', 'Nova', 'Onyx'])
    assert.ok(js.includes(`name: '${name}'`), `missing name ${name}`);
  // Distinct structures
  assert.match(js, /robot1Svg/);                        // Pearl glossy claw robot
  assert.match(js, /pearlShell/); assert.match(js, /pearlClawHand/);
  assert.match(js, /robot-peek-2/);                     // Bubbles right-corner peek
  assert.match(js, /robot2Svg/); assert.match(js, /bubbles-eye/); assert.doesNotMatch(js, /data:image\/png/);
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
  assert.match(css, /--bot-nav-top: calc\(69px \+ env\(safe-area-inset-bottom, 0px\)\)/);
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

test('tap opens chat, show-hide works; all four robots draggable', () => {
  const js = read('js/widget.js');
  assert.doesNotMatch(js, /bot-float/);
  assert.match(js, /const DRAGGABLE = \{ classic: 'bar', violet: 'any', mint: 'any', sunny: 'right' \}/);
  assert.match(js, /place: applyPos/);
  assert.match(js, /addEventListener\('click', \(\) => \{ if \(Date\.now\(\) < suppressClickUntil\) return; window\.AIWidget\?\.open\?\.\(\); \}\)/);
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
  assert.match(read('sw.js'), /couple-pwa-v183/);
});

test('robot 2 Bubbles: chibi pink/white SVG facing user, Nova size/spot, any-edge drag', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  const html = read('index.html');
  assert.match(html, /<aside id="robot-peek-2" class="robot-peek-2" aria-label="Friendly peeking robot" data-robot-peek="2" hidden><\/aside>/);
  assert.match(js, /violet: \{ name: 'Bubbles', hands: '#f9a8d4' \}/);
  assert.match(js, /function robot2Svg\(suffix = ''\)/);
  assert.match(js, /viewBox="0 0 176 208"/);
  assert.match(js, /robot2Svg\('Picker'\)/);
  assert.match(js, /robot2Svg\(''\)/);
  assert.doesNotMatch(js, /ROBOT2_IMG|robot2Img|data:image\/png|Buddy/);
  for (const id of ['bubblesShell','bubblesBody','bubblesPink','bubblesEar','bubblesEyeRim','bubblesIris','bubblesPupil','bubblesBlack','bubblesHand','bubblesScreen','bubblesAO','bubblesSoft','bubblesHeadClip'])
    assert.ok(js.includes(`id="${id}\${s}"`), `bubbles def ${id} with suffix`);
  // Structure/colours from reference
  assert.match(js, /class="bubbles-antennae"/);
  assert.match(js, /class="bubbles-ears"/);
  assert.match(js, /bubblesEye\(56, s\)/); assert.match(js, /bubblesEye\(120, s\)/);
  assert.match(js, /#22d3ee/); assert.match(js, /#ec4899/); assert.match(js, /#f9a8d4/);
  assert.match(js, /class="bubbles-mouth" d="M-13 -3 Q0 10 13 -3"/);
  assert.match(js, /class="bubbles-chest-screen"/);
  assert.match(js, /class="bubbles-legs"/); assert.match(js, /class="bubbles-arms"/);
  assert.doesNotMatch(js, /class="bubbles-eye"[^>]*transform=/);
  assert.doesNotMatch(js, /class="bubbles-mouth"[^>]*transform=/);
  // Default + migration to Pearl; picker choice respected after
  assert.match(js, /read\('style_v3'\)/);
  assert.match(js, /write\('style_v3', 'classic'\)/);
  assert.match(js, /peek2\.hidden = isHidden\(\) \|\| style\(\) !== 'violet'/);
  assert.match(css, /\.ai-widget-root\.is-open \.robot-peek-2/);
  assert.match(css, /\.is-robot2-edge \.ai-widget-launcher \{ display: none !important; \}/);
  assert.match(read('js/app.js'), /closest\('#robot-peek-2'\)/);
  // Geometry: same size/spot as Nova — 50x64 box, right:8px — but
  // standing flush on the bar: bottom is exactly --bot-nav-top (no
  // +8px gap), no bob lifting her feet, blink/smile still 5s
  assert.match(css, /--bottom-nav-height: var\(--bot-nav-top\)/);
  assert.match(css, /\.robot-peek-2 \{[^}]*right: max\(8px, env\(safe-area-inset-right, 0px\)\);[^}]*bottom: var\(--bot-nav-top\);[^}]*width: 50px; height: 64px;[^}]*z-index: 31;[^}]*pointer-events: none;[^}]*\}/);
  assert.doesNotMatch(css, /\.robot-peek-2 \{[^}]*animation:/); // no bob: feet stay on the bar
  assert.doesNotMatch(css, /bubblesBob/);
  // Soles flush: art height follows the viewBox (no letterbox gap
  // under the feet) anchored to the box bottom, and no shadow below
  // her legs — no ground-shadow ellipse in the SVG, no downward
  // drop-shadow offset in CSS
  assert.match(css, /\.robot-peek-2__hit \{[^}]*pointer-events: auto;[^}]*align-items: flex-end;[^}]*width: 50px; height: 64px;[^}]*touch-action: none;/);
  assert.match(css, /\.ai-bot-violet \{[^}]*width: 50px;[^}]*height: auto;[^}]*filter: drop-shadow\(-3px 0 8px/);
  assert.doesNotMatch(js, /cx="88" cy="203"/); // removed black shadow ellipse under her feet
  // Other robots checked: Nova's cyan hover shadow is intentional
  // (she flies); Pearl/Onyx have no ground-shadow ellipse at all
  assert.match(js, /class="nova-shadow" cx="80" cy="200"[^>]*fill="#22d3ee"/);
  assert.equal((js.match(/-shadow"/g) || []).length, 1);
  // Saved drag position still wins over the flush default
  assert.match(js, /if \(peek2 && isFinite\(p\.y\)\) \{[\s\S]*?peek2\.style\.left = `\$\{c\.x\}px`; peek2\.style\.top = `\$\{c\.y\}px`;/);
  assert.match(css, /\.robot-peek-2\.is-dragging/);
  assert.match(css, /\.robot-peek-2 \.bubbles-eye \{[\s\S]*?animation: botBlink 5s ease-in-out infinite;/);
  assert.match(css, /\.robot-peek-2 \.bubbles-mouth \{[\s\S]*?animation: botSmile 5s ease-in-out infinite;/);
  assert.match(css, /\.bot-paused \.bubbles-eye/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.robot-peek-2 \.bubbles-eye,[\s\S]*?animation: none !important;/);
  assert.match(read('sunlit.css'), /\.bot-picker \.bot-card \.ai-bot-violet \{ width: 34px/);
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
  assert.match(css, /\.is-robot1-pearl \.ai-widget-launcher \{[\s\S]*?width: 50px; height: 48px[\s\S]*?touch-action: none/);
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
  assert.match(css, /\.is-robot4-onyx \.ai-widget-launcher \{[\s\S]*?width: 55px; height: 48px[\s\S]*?touch-action: none/); // 40% smaller live, 48px tap target
  assert.match(css, /\.is-robot4-onyx \.ai-widget-launcher-icon \{[\s\S]*?height: 40px; margin-top: 8px/);
  assert.match(css, /\.is-robot4-onyx \.bot-hands \{[\s\S]*?bottom: calc\(var\(--bot-nav-top\) - 7px\);[\s\S]*?width: 55px; height: 11px/);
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
  assert.match(js, /write\(`pos_\$\{id\}_v1`, JSON\.stringify\(s\)\)/); // Bubbles/Nova any-edge snap
  assert.match(js, /write\('pos_sunny_v1'/);
  assert.match(js, /isFinite\(p\.y\)/); // old Bubbles bar-mode {x}-only save ignored
  assert.match(js, /write\(`pos_\$\{id\}_v1`, JSON\.stringify\(\{ x: clampBarX/); // Pearl/Bubbles bar positions
  assert.match(js, /contextmenu/);
  // Pure helpers, actually executed
  const m = js.match(/\/\* drag-helpers:start \*\/([\s\S]*?)\/\* drag-helpers:end \*\//);
  assert.ok(m, 'drag helpers block');
  const { HOLD_MS, clampPos, snapEdge, clampRightY, clampBarX } =
    new Function(`${m[1]}; return { HOLD_MS, clampPos, snapEdge, clampRightY, clampBarX };`)();
  assert.equal(HOLD_MS, 2000);
  assert.deepEqual(clampPos(-50, 9999, 50, 64, 390, 746), { x: 4, y: 678 });
  assert.deepEqual(snapEdge(10, 400, 50, 64, 390, 746), { edge: 'left', x: 4, y: 400 });
  assert.deepEqual(snapEdge(200, 20, 50, 64, 390, 746), { edge: 'top', x: 200, y: 8 });
  assert.deepEqual(snapEdge(330, 400, 50, 64, 390, 746), { edge: 'right', x: 336, y: 400 });
  assert.deepEqual(snapEdge(200, 700, 50, 64, 390, 746), { edge: 'bottom', x: 200, y: 678 });
  assert.equal(clampRightY(-100, 128, 746), 8);
  assert.equal(clampRightY(9999, 128, 746), 614);
  assert.equal(clampRightY(300, 128, 746), 300);
  // Bar drag (Pearl): x clamped within screen margins
  assert.equal(clampBarX(-50, 50, 390), 4);
  assert.equal(clampBarX(170, 50, 390), 170);
  assert.equal(clampBarX(9999, 50, 390), 336);
  assert.equal(clampBarX(100, 50, 54), 4); // narrow screen stays in bounds
});

test('AI robot picker: end of More menu, one systematic row, selected ring, hint', () => {
  const js = read('js/widget.js');
  const css = read('sunlit.css');
  const html = read('index.html');
  assert.match(html, /class="bot-settings-title">AI robot</);
  assert.match(html, /class="bot-hint">Hold robot 2s to move</);
  assert.match(html, /data-bot-toggle[^>]*aria-label="Show AI robot"/);
  // Picker is the last block in the More menu popover (after Log out)
  assert.ok(html.indexOf('bot-settings') > html.indexOf('logout-btn'), 'picker at end of More menu');
  assert.match(js, /class="bot-card" role="radio"/);
  assert.match(js, /class="bot-card-art"/);
  assert.match(js, /class="bot-card-name"/);
  assert.match(js, /class="bot-card-check"/);
  // One row of four equal cells, small systematic previews, >=44px targets
  assert.match(css, /\.bot-picker \{[\s\S]*?grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);[\s\S]*?gap: 6px;/);
  assert.match(css, /\.bot-picker \.bot-card \{[\s\S]*?min-height: 76px;/);
  assert.match(css, /\.bot-card-art \{[\s\S]*?align-items: flex-end;[\s\S]*?height: 44px;/);
  assert.match(css, /\.bot-picker \.bot-card\[aria-checked="true"\] \{[\s\S]*?border-color: var\(--sun-mustard\);/);
  assert.match(css, /\.bot-picker \.bot-card\[aria-checked="true"\] \.bot-card-check \{ display: flex; \}/);
  assert.match(css, /\.bot-picker \.bot-card:active \{ transform: scale\(\.94\); \}/);
  for (const cls of ['violet', 'mint'])
    assert.match(css, new RegExp(`\\.bot-picker \\.bot-card \\.ai-bot-${cls} \\{ width: \\d+px; height: auto; max-height: 44px;`));
  // Pearl + Onyx previews stay proportionally smaller (preview only)
  assert.match(css, /\.bot-picker \.bot-card \.ai-bot-classic \{ width: 26px; height: auto; max-height: 30px; align-self: center; \}/);
  assert.match(css, /\.bot-picker \.bot-card \.ai-bot-sunny \{ width: 28px; height: auto; max-height: 30px; align-self: center; \}/);
});
