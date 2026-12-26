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
  assert.match(js, /data-cal-view="month">Monthly/);
  assert.match(js, /data-cal-view="year">Yearly/);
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
  const css = read('roster-refresh.css');
  assert.match(css, /\.cal-segmented button \{ min-height:44px/);
  assert.match(css, /\.yr-year \{ display:grid; grid-template-columns:repeat\(2/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{ #view-roster \.cal-segmented/);
  assert.match(read('sw.js'), /couple-pwa-v97/);
});
