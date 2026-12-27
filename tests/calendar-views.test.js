const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function loadRoster() {
  const sandbox = { window: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console };
  vm.createContext(sandbox);
  vm.runInContext(read('js/roster.js'), sandbox);
  return sandbox.window.RosterView;
}

test('calendar: relative day labels', () => {
  const { relativeDayLabel } = loadRoster();
  assert.equal(relativeDayLabel('2026-12-26', '2026-12-26'), 'Today');
  assert.equal(relativeDayLabel('2026-12-27', '2026-12-26'), 'Tomorrow');
  assert.equal(relativeDayLabel('2026-12-25', '2026-12-26'), 'Yesterday');
  assert.equal(relativeDayLabel('2026-11-26', '2026-12-26'), '30 days ago');
  assert.equal(relativeDayLabel('2027-02-09', '2026-12-26'), 'Coming up in 45 days');
  assert.equal(relativeDayLabel('bad', '2026-12-26'), '');
});

test('calendar: day diff is DST-proof (Sydney DST ends 2026-04-05, starts 2026-10-04)', () => {
  const { dayDiff, relativeDayLabel } = loadRoster();
  assert.equal(dayDiff('2026-04-04', '2026-04-06'), 2);
  assert.equal(dayDiff('2026-10-03', '2026-10-05'), 2);
  assert.equal(dayDiff('2026-12-31', '2027-01-01'), 1);
  assert.equal(dayDiff('2024-02-28', '2024-03-01'), 2); // leap year
  assert.equal(relativeDayLabel('2026-04-05', '2026-04-04'), 'Tomorrow');
});

test('calendar: monthly/yearly switcher, date jump, year grid wiring', () => {
  const js = read('js/roster.js');
  assert.match(js, /data-cal-view="month">Month/);
  assert.match(js, /data-cal-view="year">Year/);
  assert.match(js, /id="cal-jump-date"/);
  assert.match(js, /data-year-month/);
  assert.match(js, /data-year-date/);
  assert.match(js, /rel-day-pill/);
  assert.match(js, /renderYearGrid/);
  // ICS export/import preserved
  assert.match(js, /data-ics-export/);
  assert.match(js, /data-ics-import/);
});

test('calendar: styles use tokens, 44px controls, reduced motion, cache v97', () => {
  const css = read('themes.css');
  assert.match(css, /\.cal-segmented button \{[^}]*min-height:38px/);
  assert.match(read('ui-refresh.css'), /\.yr-year \{ display:grid; grid-template-columns:repeat\(2/);
  assert.match(css, /prefers-reduced-motion:reduce\) \{\n  #view-roster \.roster-calendar-main \.cal-slide-next/);
  assert.match(read('sw.js'), /couple-pwa-v139/);
});

test('calendar: iOS redesign — big title, today circle, selected ring, other-month, shift label', () => {
  const js = read('js/roster.js'), css = read('themes.css');
  assert.match(js, /class="cal-title-main"/);
  assert.doesNotMatch(js, /cal-prev|cal-next/); // swipe/drag/wheel, no arrows
  assert.match(js, /id="cal-today" class="cal-today-btn">Today</);
  assert.match(js, /'is-other'/);
  assert.doesNotMatch(js, /cal-shift-label/); // no truncated company text in cells
  assert.doesNotMatch(js, /day-tint/); // no tinted/diagonal cell boxes
  assert.doesNotMatch(js, /cal-bar/); // no dash line under dates
  assert.match(js, /class="legend-dot"/);
  assert.match(js, /cal-slide-next/);
  assert.match(js, /ArrowLeft/);
  assert.match(js, /class="cal-dots"/);
  assert.match(js, /wknd-sun/);
  assert.match(css, /\.cal-title-main \{\n  font-size:clamp\(20px,5\.6vw,27px\); font-weight:800/);
  assert.match(css, /\.cal-day\.is-today \.ad-num \{\n  background:var\(--sun-terra-fill\); color:var\(--on-accent\)/);
  assert.match(css, /\.cal-day\.is-selected \.ad-num \{\n  box-shadow:inset 0 0 0 2px var\(--sun-terra-text\)/);
  assert.match(css, /\.cal-day\.is-other \.ad-num \{ color:var\(--sun-ink-2\); opacity:\.38/);
  assert.match(css, /\.cal-nav-btn \{\n  width:40px; min-width:40px; height:44px/);
  assert.match(css, /\.cal-today-btn \{\n  min-height:44px; padding:0 8px; border:0/);
  assert.match(read('ui-refresh.css'), /prefers-reduced-motion:reduce\)\{ \.cal-picker\{animation:none\}/);
  // Shift data / add / edit / ICS paths untouched
  assert.match(js, /data-ics-export/);
  assert.match(js, /submitNewShift/);
  assert.match(js, /submitEdit/);
});

test('calendar redesign: borderless grid, exact-colour dots only, compact header/detail', () => {
  const js = read('js/roster.js'), css = read('themes.css');
  // One-line title, weather/ICS inside the ... menu, compact Month/Year.
  assert.match(js, /month: 'long' \}\) \+ ' ' \+ state\.year/);
  assert.doesNotMatch(js, /cal-title-sub/);
  assert.match(js, /cal-menu-list">\s*<button type="button" id="weather-toggle"/);
  assert.match(css, /\.cal-title-main \{[^}]*white-space:nowrap/);
  // No boxes/tints/diagonals: final layer forces transparent borderless cells.
  assert.match(css, /\.cal-day\.is-weekend,[\s\S]*?border:0; outline:none; border-radius:0;\n  background:transparent; box-shadow:none/);
  assert.match(css, /\.cal-grid \{[^}]*grid-auto-rows:52px/);
  assert.match(css, /\.cal-day \.ad-num \{[^}]*width:34px; height:34px;[^}]*font-size:17px/);
  assert.match(css, /\.cal-day\.is-today\.is-selected \.ad-num \{[^}]*box-shadow:0 0 0 2px var\(--sun-card\), 0 0 0 4px/);
  assert.doesNotMatch(css, /cal-bar/);
  assert.match(js, /visibleEntries\.slice\(0, 3\)/);
  assert.match(js, /entryColor\(s\)/);
  // Legend dot+ink, yearly exact dot, compact detail head.
  assert.match(css, /\.legend-item \{[^}]*background:none; color:var\(--sun-ink\)/);
  assert.match(js, /--yr-dot:/);
  assert.match(css, /\.yr-day\.has-entries::after \{[^}]*background:var\(--yr-dot/);
  assert.match(js, /weekday: 'short', day: 'numeric', month: 'short'/);
  assert.match(css, /\.cal-day-head h3 \{[^}]*flex-wrap:nowrap/);
  assert.match(css, /@keyframes cal-slide-next/);
});
