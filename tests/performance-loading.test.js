'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('all app scripts are deferred so HTML parsing is not blocked by script execution', () => {
  const html = read('index.html');
  const tags = html.match(/<script\\b[^>]*\\bsrc=[^>]*><\\/script>/g) || [];
  assert.ok(tags.length > 10, 'expected the app script bundle');
  for (const tag of tags) assert.match(tag, /\\bdefer(?:\\s|>)/, tag);
});

test('roster hydration does not wait for optional weather or geolocation', () => {
  const source = read('js/roster.js');
  const start = source.indexOf('async function hydrateState()');
  const end = source.indexOf('// Everything the parts need', start);
  assert.ok(start >= 0 && end > start, 'hydrateState should be present');
  const hydrate = source.slice(start, end);
  assert.match(hydrate, /state\\.shifts\\s*=\\s*await window\\.DB\\.listShifts\\(\)/);
  assert.match(hydrate, /void loadWeather\\(\\)\\.then/);
  assert.doesNotMatch(hydrate, /await loadWeather\\(/);
});

test('large robot picker previews are only requested after the picker becomes visible', () => {
  const source = read('js/widget.js');
  assert.match(source, /pickerPreviewObserver\\s*=\\s*new IntersectionObserver/);
  assert.match(source, /picker\\.addEventListener\\('pointerdown', startPickerPreviews/);
  const drawStart = source.indexOf('function draw()');
  const drawEnd = source.indexOf('let giggleTimer', drawStart);
  const draw = source.slice(drawStart, drawEnd);
  assert.doesNotMatch(draw, /renderPickerThumbnails\\(\\);\\s*\\n\\s*}/);
});
