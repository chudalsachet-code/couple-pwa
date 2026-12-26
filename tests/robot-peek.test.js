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
  for (const name of ['Pearl', 'Buddy', 'Nova', 'Atlas'])
    assert.ok(js.includes(`name: '${name}'`), `missing name ${name}`);
  // Distinct structures
  assert.match(js, /robot1Svg/);                        // Pearl glossy claw robot
  assert.match(js, /pearlShell/); assert.match(js, /pearlClawHand/);
  assert.match(js, /robot-peek-2/);                     // Buddy user-supplied peek
  assert.match(js, /eyeWet/);                           // Buddy big wet eyes
  assert.match(js, /nova-visor/); assert.match(js, /nova-antennae/); assert.match(js, /nova-ears/); assert.match(js, /is-robot3-nova/); // Nova flying robot
  assert.match(js, /atlas-visor/); assert.match(js, /atlas-grip/); assert.match(js, /is-robot4-atlas/); // Atlas humanoid
  // Distinct colour families + matching hands
  for (const hex of ['#11161c', '#f7c948', '#a8c8f0', '#e8eef4'])
    assert.ok(js.includes(hex), `missing colour ${hex}`);
  assert.match(js, /nova-eye/);
  assert.match(js, /#ff8fab/); // Buddy blush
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

test('tap opens chat, show-hide works; only Nova/Atlas draggable', () => {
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
  assert.match(read('sw.js'), /couple-pwa-v81/);
});

test('robot 2 Buddy: door-peek lean-in with little body, cropped, 5s beat', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  const html = read('index.html');
  assert.match(html, /<aside id="robot-peek-2" class="robot-peek-2" aria-label="Friendly peeking robot" data-robot-peek="2" hidden><\/aside>/);
  assert.match(js, /class="robot-peek-2__hit" aria-label="Say hi to robot"/);
  assert.match(js, /viewBox="0 0 150 190" width="120" height="152"/);
  for (const id of ['botShell', 'botCap', 'eyeRim', 'eyeWet', 'visorGlass', 'torso', 'collar'])
    assert.ok(js.includes(`id="${id}\${s}"`), `gradient ${id} with per-instance suffix`);
  assert.match(js, /robot2Svg\('Picker'\)/);
  // Cream/yellow reference look, big glossy blue wet eyes
  assert.match(js, /#fdf6e3/); assert.match(js, /#ffd93d/);
  assert.match(js, /stop-color="#2fc7f2"/); // huge cyan iris
  assert.match(js, /r="19\.5" fill="url\(#eyeRim/); // silver eye rims
  // Wrapper positioning: CSS animation transforms override transform=""
  // attributes (detached-eyes bug), so animated groups must not carry one.
  assert.doesNotMatch(js, /class="bot-eye"[^>]*transform=/);
  assert.doesNotMatch(js, /class="bot-hand-right"[^>]*transform=/);
  assert.doesNotMatch(js, /class="bot-head"[^>]*transform=/);
  assert.doesNotMatch(js, /class="bot-lean"[^>]*transform=/);
  assert.doesNotMatch(js, /class="bot-mouth"[^>]*transform=/);
  assert.match(js, /<g transform="translate\(40,58\)"><g class="bot-eye">/);
  assert.match(js, /<g transform="translate\(86,58\)"><g class="bot-eye">/);
  assert.match(js, /<g transform="translate\(18,104\)"><g class="bot-hand-right">/); // wave near cheek
  assert.match(js, /class="bot-hand-left"/); // grip hand high beside head
  assert.match(js, /<rect x="101" y="25" width="29"/); // grip fingers straddle edge
  assert.match(js, /class="bot-lean"/);
  assert.match(js, /class="bot-body"/); // little torso below head
  assert.match(js, /url\(#collar/); // blue collar
  assert.match(js, /cx="48" cy="144" r="8\.5"/); // chest button
  assert.match(js, /class="bot-mouth" d="M57 92 Q63 97\.5 69 92"/);
  assert.match(js, /#ff8fab" opacity="\.28"/);
  // Realistic shading: radial shell, AO/specular, metallic rim, filters
  for (const id of ['pupil', 'hand', 'ao', 'glow', 'soft', 'headClip'])
    assert.ok(js.includes(`id="${id}\${s}"`), `realism def ${id} with suffix`);
  assert.match(js, /feGaussianBlur/);
  assert.doesNotMatch(js, /<image|data:image|\.jpg|\.png/); // stock photo not embedded
  // Default + one-time migration to Pearl; picker choice respected after
  assert.match(js, /read\('style_v3'\)/);
  assert.match(js, /write\('style_v3', 'classic'\)/);
  assert.match(js, /write\('style_v3', pick\.dataset\.botStyle\)/);
  // Visibility matrix wiring
  assert.match(js, /peek2\.hidden = isHidden\(\) \|\| style\(\) !== 'violet'/);
  assert.match(css, /\.ai-widget-root\.is-open \.robot-peek-2/);
  assert.match(css, /\.is-robot2-edge \.ai-widget-launcher \{ display: none !important; \}/);
  assert.match(read('js/app.js'), /closest\('#robot-peek-2'\)/);
  // Geometry: right:0, 30px crop, just above nav, z-31 (nav 30 < robot < chat 32 < sheets 60+)
  assert.match(css, /--bottom-nav-height: 64px/);
  assert.match(css, /\.robot-peek-2 \{[\s\S]*?right: 0;[\s\S]*?bottom: calc\(var\(--bottom-nav-height, 64px\) \+ env\(safe-area-inset-bottom, 0px\) - 4px\);[\s\S]*?z-index: 31;[\s\S]*?pointer-events: none;[\s\S]*?transform: translate3d\(34px, 0, 0\);[\s\S]*?animation: botPeekIdle 5s ease-in-out infinite;/);
  assert.match(css, /\.robot-peek-2__hit \{[\s\S]*?pointer-events: auto;/);
  assert.match(css, /@keyframes botPeekIdle \{[\s\S]*?translate3d\(34px, 0, 0\)[\s\S]*?translate3d\(20px, -2px, 0\)/);
  for (const kf of ['botPeekIdle', 'botLean', 'botHeadTilt', 'botWaveRight', 'botBlink', 'botSmile'])
    assert.match(css, new RegExp(`@keyframes ${kf} \\{`), `missing ${kf}`);
  assert.match(css, /animation: botWaveRight 5s ease-in-out infinite/);
  assert.match(css, /animation: botBlink 5s ease-in-out infinite/);
  assert.match(css, /animation: botSmile 5s ease-in-out infinite/);
  assert.match(css, /@keyframes botBlink \{[\s\S]*?11%\s+\{ transform: scaleY\(0\.08\); \}/);
  assert.match(css, /\.bot-paused \.robot-peek-2,[\s\S]*?animation-play-state: paused;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.robot-peek-2,[\s\S]*?animation: none;/);
  assert.match(css, /\.bot-picker \.robot-peek-2__svg \{ width: 56px/);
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

test('nova 30% smaller + atlas head-only + 2s long-press edge drag', () => {
  const js = read('js/widget.js');
  const css = read('mobile.css');
  // Nova 72x92 -> 50x64, touch-action none for drag
  assert.match(css, /\.is-robot3-nova \.ai-widget-launcher \{[\s\S]*?width: 50px; height: 64px[\s\S]*?touch-action: none/);
  // Atlas artwork + placement
  assert.match(js, /sunny: \{ name: 'Atlas', hands: '#e8eef4' \}/);
  assert.match(js, /function robot4Svg\(suffix = ''\)/);
  assert.match(js, /viewBox="0 0 160 174"/);
  for (const id of ['atlasShell', 'atlasVisor', 'atlasDark', 'atlasAO', 'atlasGlow', 'atlasSoft', 'atlasHeadClip', 'atlasVisorClip', 'atlasEye'])
    assert.ok(js.includes(`id="${id}\${s}"`), `atlas def ${id}`);
  assert.match(js, /robot4Svg\('Picker'\)/); assert.match(js, /robot4Svg\(''\)/);
  assert.match(js, /class="atlas-head"/); assert.match(js, /class="atlas-visor-glow"/);
  assert.match(js, /class="atlas-grip"/); assert.match(js, /atlasFinger\(116, 97, 44, s\)/);
  assert.match(js, /class="atlas-wave"/); assert.match(js, /class="atlas-eye"/); assert.match(js, /class="atlas-mouth"/);
  assert.match(js, /class="atlas-chin"/); assert.match(js, /class="atlas-neck"/);
  assert.doesNotMatch(js, /atlas-body|atlas-arm|atlasTorsoClip/); // head-only, no torso
  assert.doesNotMatch(js, /class="atlas-head"[^>]*transform=/);
  assert.doesNotMatch(js, /class="atlas-visor-glow"[^>]*transform=/);
  assert.doesNotMatch(js, /class="atlas-eye"[^>]*transform=/);
  assert.doesNotMatch(js, /class="atlas-wave"[^>]*transform=/);
  assert.doesNotMatch(js, /class="atlas-mouth"[^>]*transform=/);
  assert.match(css, /\.is-robot4-atlas \.ai-widget-launcher \{[\s\S]*?right: -16px;[\s\S]*?width: 96px; height: 104px[\s\S]*?touch-action: none/);
  assert.match(css, /@keyframes atlasTilt/); assert.match(css, /@keyframes atlasGlow/); assert.match(css, /@keyframes atlasWave/);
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
