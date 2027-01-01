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

test('range: inclusive dates across month and year boundaries', () => {
  const { shiftRangeDates, rangeDateLabel } = loadRoster();
  assert.deepEqual([...shiftRangeDates('2027-01-05', '2027-01-09').dates],
    ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']);
  assert.deepEqual([...shiftRangeDates('2026-12-30', '2027-01-02').dates],
    ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual([...shiftRangeDates('2024-02-28', '2024-03-01').dates],
    ['2024-02-28', '2024-02-29', '2024-03-01']); // leap year
  assert.deepEqual([...shiftRangeDates('2027-01-05', '2027-01-05').dates], ['2027-01-05']);
  assert.equal(rangeDateLabel('2027-01-05', '2027-01-09'), 'Tue 5 – Sat 9 Jan');
  assert.equal(rangeDateLabel('2026-12-30', '2027-01-02'), 'Wed 30 Dec 2026 – Sat 2 Jan 2027');
});

test('range: validation — reversed, invalid and over the 62-day cap', () => {
  const { shiftRangeDates, MAX_SHIFT_RANGE_DAYS } = loadRoster();
  assert.equal(MAX_SHIFT_RANGE_DAYS, 62);
  assert.match(shiftRangeDates('2027-01-09', '2027-01-05').error, /on or after/);
  assert.match(shiftRangeDates('2027-02-30', '2027-03-01').error, /valid From/);
  assert.match(shiftRangeDates('2027-01-01', 'bad').error, /valid To/);
  assert.equal(shiftRangeDates('2027-01-01', '2027-03-03').dates.length, 62); // exactly at cap
  assert.match(shiftRangeDates('2027-01-01', '2027-03-04').error, /63 days\. Choose up to 62/);
});

test('range: exact duplicate detection (person/company/date/times)', () => {
  const { isExactShiftDuplicate } = loadRoster();
  const existing = { entry_type: 'Shift', person: 'Sachet', company: 'Rose Lodge', shift_date: '2027-01-05', start_time: '07:00', end_time: '14:00' };
  const candidate = { person: 'Sachet', company: ' rose lodge ', shift_date: '2027-01-05', start_time: '7:00 AM', end_time: '2:00 PM' };
  assert.equal(isExactShiftDuplicate(existing, candidate), true);
  assert.equal(isExactShiftDuplicate(existing, { ...candidate, end_time: '3:00 PM' }), false);
  assert.equal(isExactShiftDuplicate(existing, { ...candidate, person: 'Sandhya' }), false);
  assert.equal(isExactShiftDuplicate(existing, { ...candidate, shift_date: '2027-01-06' }), false);
  assert.equal(isExactShiftDuplicate({ ...existing, entry_type: 'Event' }, candidate), false);
  // Overnight duplicate still matches.
  assert.equal(isExactShiftDuplicate(
    { ...existing, start_time: '22:00', end_time: '06:00' },
    { ...candidate, start_time: '10:00 PM', end_time: '6:00 AM' }), true);
});

test('range: form wiring — From/To, Several days toggle, preview, save flow', () => {
  const js = read('js/roster.js'), css = read('themes.css');
  assert.match(js, /id="shift-date-from"/);
  assert.match(js, /id="shift-date-to"/);
  assert.match(js, /id="shift-range-toggle"[^>]*><span>Several days/);
  assert.match(js, /id="shift-range-preview" aria-live="polite"/);
  assert.match(js, /shift\$\{dates\.length === 1 \? '' : 's'\} · \$\{rangeDateLabel\(from, to\)\}/);
  assert.match(js, /Save \$\{dates\.length\} shifts/);
  // Events single-day; range field for Shift + Travel (v254) only.
  assert.match(js, /rangeField\?\.classList\.toggle\('hidden', !\(isShift \|\| isTravel\)\)/);
  assert.match(js, /let dates = \[state\.selectedDate\]/);
  // Duplicates skipped + reported; conflicts pre-checked; rollback on partial failure.
  assert.match(js, /some\(existing => isExactShiftDuplicate\(existing, candidate\)\)\) \{ skipped \+= 1; continue; \}/);
  assert.match(js, /duplicate\$\{skipped === 1 \? '' : 's'\} skipped/);
  assert.match(js, /deleteShift\(record\)/);
  assert.match(js, /none were added/);
  // Weekly repeat disabled while a range is on; edit stays single.
  assert.match(js, /repeat\.disabled = Boolean\(isShift && toggle\?\.checked\)/);
  assert.doesNotMatch(js, /edit-shift-form[\s\S]{0,200}shift-date-from/);
  // No keyboard auto-open: date inputs are never focused programmatically.
  assert.doesNotMatch(js, /shift-date-(from|to)'\)[^\n]*\.focus\(/);
  // Theme-token styling for the range field.
  assert.match(css, /\.shift-range-toggle \{[^}]*border:1px solid var\(--sun-line\)/);
  assert.match(css, /\.shift-range-preview\.is-error \{ color:var\(--danger\)/);
  assert.match(read('sw.js'), /couple-pwa-v261/);
});

test('calendar: no dash/bar line under any date, dots only', () => {
  for (const f of ['js/roster.js', 'js/home.js', 'themes.css', 'desktop.css', 'ui-refresh.css']) {
    assert.doesNotMatch(read(f), /cal-bar|is-dense/, f);
  }
  const js = read('js/roster.js'), css = read('themes.css');
  assert.match(js, /dotColors\(visibleEntries\)\.slice\(0, 3\)/); // up to 3 dots
  assert.match(js, /hol-dot/); // holiday dot kept
  assert.match(js, /bs-shadow/); // BS shadow kept
  assert.match(css, /\.cal-grid \{[^}]*grid-auto-rows:52px/);
  assert.match(css, /cal-grid:has\(\.bs-shadow\) \{ grid-auto-rows:62px/);
  assert.match(read('desktop.css'), /\.cal-grid \{ grid-auto-rows: 66px; \}/);
});
