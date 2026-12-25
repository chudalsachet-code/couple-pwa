'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('all app scripts are deferred so HTML parsing is not blocked by script execution', () => {
  const html = read('index.html');
  const tags = html.match(/<script\b[^>]*\bsrc=[^>]*><\/script>/g) || [];
  assert.ok(tags.length > 10, 'expected the app script bundle');
  for (const tag of tags) assert.match(tag, /\bdefer(?:\s|>)/, tag);
});

test('roster hydration does not wait for optional weather or geolocation', () => {
  const source = read('js/roster.js');
  const start = source.indexOf('async function hydrateState()');
  const end = source.indexOf('// Everything the parts need', start);
  assert.ok(start >= 0 && end > start, 'hydrateState should be present');
  const hydrate = source.slice(start, end);
  assert.match(hydrate, /state\.shifts\s*=\s*await window\.DB\.listShifts\(\)/);
  assert.match(hydrate, /void loadWeather\(\)\.then/);
  assert.match(hydrate, /renderWeather\(container, buildModel\(\)\)/);
  assert.doesNotMatch(hydrate, /await loadWeather\(/);
  assert.doesNotMatch(hydrate, /container\) paint\(\)/);
});

test('large robot picker previews are only requested after the picker becomes visible', () => {
  const source = read('js/widget.js');
  assert.match(source, /pickerPreviewObserver\s*=\s*new IntersectionObserver/);
  assert.match(source, /picker\.addEventListener\('pointerdown', startPickerPreviews/);
  const previewCall = source.match(/const startPickerPreviews = \(\) => \{([\s\S]*?)\n      \};/);
  assert.ok(previewCall, 'preview loading should be wrapped in a deferred callback');
  assert.match(previewCall[1], /renderPickerThumbnails\(\)/);
  assert.equal((source.match(/renderPickerThumbnails\(\)/g) || []).length, 2,
    'the preview renderer should only be declared and called by the deferred callback');
});


test('first usable tab is not blocked by service-worker setup, settings sync or push readiness', () => {
  const app = read('js/app.js');
  const start = app.indexOf('async function bootApp()');
  const firstTab = app.indexOf('await switchTab(startTab)', start);
  assert.ok(start >= 0 && firstTab > start, 'bootApp should render the selected tab');
  const startup = app.slice(start, firstTab);
  assert.match(startup, /void \(async \(\) => \{/);
  assert.match(startup, /const settingsSync = Promise\.resolve\(\)/);
  assert.doesNotMatch(startup, /await navigator\.serviceWorker\.register/);
  assert.doesNotMatch(startup, /await navigator\.serviceWorker\.ready/);
  assert.doesNotMatch(startup, /await window\.DB\?\.pullSettings/);
  assert.doesNotMatch(startup, /await window\.PushNotifications\?\.init/);
});

test('desktop layout overrides the later iOS mobile shell width', () => {
  const css = read('ios.css');
  const desktop = css.slice(css.lastIndexOf('/* Desktop override:'));
  assert.match(desktop, /@media \(min-width: 900px\)/);
  assert.match(desktop, /\.app-shell\s*\{[^}]*max-width:\s*1600px/s);
  assert.match(desktop, /\.tab-view,[\s\S]*?max-width:\s*1480px/);
});

test('suspension guard allows a different account to be checked after local sign-out', () => {
  const source = read('js/suspension-guard.js');
  assert.match(source, /if \(event === 'SIGNED_OUT'\)\s*\{\s*stopped = false;/);
  assert.match(source, /if \(event === 'SIGNED_IN'\) stopped = false;/);
});

test('the 3D robot render loop pauses while hidden, offscreen, reduced-motion or chat-open', () => {
  const source = read('js/widget.js');
  assert.match(source, /function robotCanAnimate\(\)/);
  assert.match(source, /document\.hidden \|\| reducedMotion\.matches \|\| bot\.dragging \|\| isHidden\(\)/);
  assert.match(source, /el\.dataset\.inViewport !== 'false'/);
  assert.match(source, /function stopRobotAnimation\(\)/);
  assert.match(source, /function syncRobotAnimation\(\)/);
  const animation = source.slice(source.indexOf('  function animateRobot'), source.indexOf('  async function mountThreeRobot'));
  assert.match(animation, /if \(!threeRobot \|\| !robotCanAnimate\(\)\) return/);
  assert.match(animation, /syncRobotAnimation\(\);/);
  assert.doesNotMatch(animation, /requestAnimationFrame\(animateRobot\);/,
    'animation frames should be scheduled only by the visibility-aware scheduler');
  assert.match(source, /new MutationObserver\(\(\) => \{ scheduleGiggle\(\); syncRobotAnimation\(\); \}\)/);
});
