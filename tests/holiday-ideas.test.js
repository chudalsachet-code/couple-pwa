const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs');
const read = f => fs.readFileSync(f, 'utf8');
global.window = {}; global.document = { addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
eval(read('js/holiday.js'));
const H = window.HolidayView;

test('upcoming holidays sorted, future only, countdown', () => {
  const out = H.upcomingHolidays('2026-12-27', { '2026-12-25': 'Christmas Day', '2026-12-28': 'Boxing Day (Observed)', '2027-01-01': "New Year's Day", '2027-01-26': 'Australia Day', '2027-03-08': 'Labour Day (VIC)' });
  assert.equal(out.length, 4);
  assert.equal(out[0].name, 'Boxing Day (Observed)');
  assert.equal(out[0].inDays, 1);
  assert.equal(out[1].inDays, 5);
});

test('free stretches from busy shift dates', () => {
  const busy = new Set(['2026-12-28', '2026-12-29', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
  const out = H.freeStretches(busy, '2026-12-27');
  assert.deepEqual(out[0], { start: '2026-12-30', end: '2027-01-01', days: 3 });
  assert.equal(H.freeStretches(new Set(), '2026-12-27').length, 0, 'no roster = unknown, not all free');
  assert.equal(H.freeStretches(null, '2026-12-27').length, 0);
});

test('offline fallback respects vibe and budget, AU + Nepal curated', () => {
  const beach = H.fallbackIdeas('Beach', 'Under $300');
  assert.equal(beach.length, 3);
  assert.match(beach[0].title, /Phillip Island|Mornington/);
  const big = H.fallbackIdeas('Food', '$1,500+');
  assert.ok(big.some(i => /Kathmandu|Melbourne/.test(i.title)));
  for (const idea of [...beach, ...big]) { assert.ok(idea.why && idea.when && idea.cost); }
});

test('wiring: More menu, Home card, AI proxy, save/remind/event, SW v209', () => {
  assert.match(read('index.html'), /data-open-holiday[\s\S]*Holiday ideas/);
  assert.match(read('index.html'), /js\/holiday\.js/);
  assert.match(read('js/home.js'), /HolidayView\?\.homeCardHtml/);
  const js = read('js/holiday.js');
  assert.match(js, /AIClient\.callJson/);
  assert.match(js, /Region\?\.holidays/);
  assert.match(js, /listShifts/);
  assert.match(js, /saveReminder/);
  assert.match(js, /entry_type: 'Event'/);
  assert.match(js, /holiday_favs_/);
  assert.match(js, /Not Muse personally/);
  for (const v of ['Beach', 'City', 'Nature', 'Relax', 'Food']) assert.match(js, new RegExp(v));
  assert.match(read('sw.js'), /holiday\.js/);
  assert.match(read('sw.js'), /couple-pwa-v254/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v254'/);
  assert.match(read('themes.css'), /v176: Holiday ideas/);
});
