'use strict';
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
test('bs: screenshot anchors convert exactly both ways', () => {
  const { bsToAdStr, adToBs } = loadRoster();
  const anchors = [
    [2083, 8, 11, '2026-12-26'], // Poush 11 (month index 8)
    [2083, 7, 8, '2026-11-24'],  // Mangsir 8
    [2083, 9, 28, '2027-02-11'], // Magh 28
    [2073, 0, 11, '2016-04-23']  // Baisakh 11
  ];
  for (const [y, m, d, ad] of anchors) {
    assert.equal(bsToAdStr(y, m, d), ad);
    assert.deepEqual({ ...adToBs(ad) }, { year: y, month: m, day: d });
  }
});
test('bs: roundtrip across range + month lengths sane', () => {
  const { bsToAdStr, adToBs, bsDaysInMonth } = loadRoster();
  for (const y of [2000, 2027, 2050, 2083, 2099]) {
    for (let m = 0; m < 12; m++) {
      const len = bsDaysInMonth(y, m);
      assert.ok(len >= 29 && len <= 32, `${y}/${m} len ${len}`);
      for (const d of [1, 15, len]) {
        assert.deepEqual({ ...adToBs(bsToAdStr(y, m, d)) }, { year: y, month: m, day: d });
      }
    }
  }
  assert.equal(bsToAdStr(2000, 0, 1), '1943-04-14');
});
test('patro: theme tokens, BS/AD toggle, wheel picker, cache v97', () => {
  const css = read('themes.css'), js = read('js/roster.js'), rc = read('roster-refresh.css');
  assert.match(css, /data-palette="patro"/);
  assert.match(css, /--sun-paper:#FBF0EE/);
  assert.match(css, /--sun-terra:#D92B2B/);
  assert.match(css, /data-palette="patro"\]\[data-theme="dark"\]/);
  assert.match(css, /--sun-paper:#0D0D10/);
  assert.match(css, /--sun-terra:#FF5A52/);
  assert.match(js, /data-cal-mode="bs">BS/);
  assert.match(js, /data-cal-mode="ad">AD/);
  assert.match(js, /roster_cal_mode/);
  assert.match(js, /patro-picker/);
  assert.match(js, /data-wheel="y"/);
  assert.match(js, /patro-bs-date/);
  assert.match(rc, /\.patro-wheel \{[^}]*scroll-snap-type:y mandatory/);
  assert.match(rc, /\.bs-day/);
  assert.match(read('sw.js'), /couple-pwa-v99/);
});
