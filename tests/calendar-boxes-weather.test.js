'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('calendar: boxed systematic grid, weekend yellow, holiday red, legend', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v129: boxed calendar'));
  assert.match(layer, /\.cal-grid \{ gap: 4px; grid-auto-rows: 56px; \}/);
  assert.match(layer, /\.cal-day,[\s\S]*?border: 1px solid var\(--sun-line\); border-radius: 12px;/);
  assert.match(layer, /\.cal-day\.is-weekend \{[\s\S]*?#E3B93E 20%/);
  assert.match(layer, /\.cal-day\.is-holiday \{[\s\S]*?var\(--danger\) 15%/);
  assert.match(layer, /\.yr-day \{[\s\S]*?border: 1px solid var\(--sun-line\);/);
  assert.match(layer, /\.yr-day\.is-weekend \{[\s\S]*?#E3B93E 20%/);
  assert.match(layer, /\.yr-day\.is-holiday \{[\s\S]*?var\(--danger\) 15%/);
  assert.match(layer, /\.legend-weekend \{/);
  assert.match(layer, /\.legend-holiday \{/);
  const js = read('js/roster.js');
  assert.match(js, /legend-weekend[\s\S]*?>Weekend</);
  assert.match(js, /legend-holiday[\s\S]*?>Public holiday</);
  assert.match(js, /holidayName \? 'is-holiday'/);
});

test('calendar title: no chevron, month+year opens wheel picker', () => {
  const js = read('js/roster.js');
  assert.doesNotMatch(js, /cal-title-chev/);
  assert.match(js, /class="cal-month-title" data-open-date-picker/);
  assert.match(js, /hit\(e, '\[data-open-date-picker\]'\)\) openDatePickerSheet\(\)/);
});

test('weather place: two lines right of temp, session-only labels', () => {
  const js = read('js/roster.js');
  assert.match(js, /wx-temp-row"><strong class="wx-temp">\$\{n\(wx\.temp, '°'\)\}<\/strong>\$\{placeHtml\}/);
  assert.match(js, /class="wx-place"><strong>/);
  const wx = read('js/weather.js');
  assert.match(wx, /sessionStorage\.setItem\(PLACE_KEY/);
  assert.match(wx, /exactLat = coords\.latitude; exactLon = coords\.longitude; \/\/ transient/);
  assert.doesNotMatch(wx, /localStorage\.setItem\(PLACE_KEY/);
  assert.match(read('themes.css'), /\.wx-place \{ display: grid;/);
});

test('form open/close: no page shake or refresh', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /if \(on && !wasOpen\) syncLock\(true\); \/\/ freeze the page before the sheet paints/);
  assert.match(ui, /const close = \(\) => \{ discardSheetForms\(card\); show\(false, \{ after: onClose \}\); \};/); // outside tap = cancel/discard
  assert.match(ui, /pendingClose = after;/);
  assert.match(ui, /if \(next === vvLast\) return;/);
  assert.match(ui, /visualViewport\?\.addEventListener\('scroll', syncVisualViewport/); // v265 keyboard reveal
  const css = read('themes.css');
  assert.match(css, /html \{ scrollbar-gutter: stable; \}/);
  assert.match(css, /animation: sheet-calm-in \.32s/);
  assert.match(css, /@keyframes sheet-calm-in \{[\s\S]*?scale\(\.985\)/);
  assert.match(read('sw.js'), /couple-pwa-v267/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v267'/);
});
