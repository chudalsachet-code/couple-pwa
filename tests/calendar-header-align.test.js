const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');

test('v142: no arrow buttons; swipe, mouse drag, wheel, keyboard step months', () => {
  const js = read('js/roster.js');
  assert.doesNotMatch(js, /cal-prev|cal-next/);
  assert.doesNotMatch(js, /Previous month|Next month/);
  assert.match(js, /touchstart/);
  assert.match(js, /mouseDrag/);
  assert.match(js, /dragSwiped/);
  assert.match(js, /on\('wheel'/);
  assert.match(js, /ArrowLeft/);
  // Title still opens the wheel date popup
  assert.match(js, /class="cal-month-title" data-open-date-picker/);
});

test('v142: header rows aligned, 44px controls, September fits', () => {
  const css = read('themes.css');
  const layer = css.slice(css.indexOf('v138: calendar header'));
  assert.match(layer, /\.cal-topbar \{[^}]*flex-wrap: nowrap/);
  assert.match(layer, /\.cal-month-title \{[^}]*justify-content: flex-start[^}]*text-align: left/);
  assert.match(layer, /\.calendar-filter-tools \{[^}]*margin-left: auto/);
  assert.match(layer, /\.cal-today-btn \{[^}]*height: 44px/);
  assert.match(layer, /\.cal-menu-btn \{[^}]*width: 44px[^}]*height: 44px/);
  assert.match(layer, /\.cal-view-bar \{[^}]*justify-content: space-between/);
  assert.match(layer, /\.cal-segmented \{[^}]*height: 44px/);
  assert.match(layer, /\.cal-jump input \{[^}]*height: 44px/);
  assert.match(layer, /\.cal-weekdays \{[^}]*grid-template-columns: repeat\(7/);
  assert.match(layer, /\.legend-item \{[^}]*text-transform: capitalize/);
  assert.match(layer, /max-width: 340px[\s\S]*cal-title-main \{ font-size: 16\.5px/);
  assert.match(read('sw.js'), /couple-pwa-v228/);
});
