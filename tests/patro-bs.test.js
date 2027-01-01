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
test('bs: Show BS dates toggle defaults off, migrates legacy BS mode once', () => {
  const { resolveShowBs } = loadRoster();
  assert.equal(resolveShowBs(null, null), false); // default OFF
  assert.equal(resolveShowBs(null, 'BS'), true); // legacy BS -> ON
  assert.equal(resolveShowBs(null, 'bs'), true); // stored lowercase form
  assert.equal(resolveShowBs(null, 'ad'), false);
  assert.equal(resolveShowBs('1', 'ad'), true); // new key wins
  assert.equal(resolveShowBs('0', 'bs'), false); // migrated then turned off stays off
  const js = read('js/roster.js');
  assert.match(js, /localStorage\.getItem\('roster_show_bs'\)/);
  assert.match(js, /localStorage\.setItem\('roster_show_bs', on \? '1' : '0'\)/);
  assert.match(js, /localStorage\.removeItem\('roster_cal_mode'\)/);
  assert.match(js, /data-bs-toggle/);
});

test('calendar: AD primary, no BS|AD toggle in Roster, BS only as shadow', () => {
  const js = read('js/roster.js'), html = read('index.html'), rc = read('themes.css');
  assert.doesNotMatch(js, /data-cal-mode/);
  assert.doesNotMatch(js, /calMode/);
  assert.doesNotMatch(js, /bsad-toggle/);
  // Toggle lives only in the header More menu.
  assert.match(html, /Show BS dates<\/span><input type="checkbox" role="switch" data-bs-toggle/);
  assert.equal((html.match(/data-bs-toggle/g) || []).length, 1);
  assert.doesNotMatch(js, /Show BS dates<\/span>/);
  // BS shadow in cells / day card / picker, each gated on the toggle.
  assert.match(js, /state\.showBs \? adToBs\(dateStr\) : null/);
  assert.match(js, /class="bs-shadow"/);
  assert.match(js, /state\.showBs && bsFullLabel\(state\.selectedDate\)/);
  assert.match(js, /cal-day-sub.*BS/);
  assert.match(js, /state\.showBs \? '<p class="cal-picker-bs"/);
  assert.match(rc, /\.bs-shadow \{\n  font-size:9px;[^}]*color:var\(--sun-ink-2\)/);
  assert.match(read('ui-refresh.css'), /\.cal-wheel \{[^}]*scroll-snap-type:y mandatory/);
});

test('patro: theme tokens still present, cache v101', () => {
  const css = read('themes.css');
  assert.match(css, /data-palette="patro"/);
  assert.match(css, /--sun-paper:#FBF0EE/);
  assert.match(css, /--sun-terra:#D92B2B/);
  assert.match(css, /data-palette="patro"\]\[data-theme="dark"\]/);
  assert.match(css, /--sun-paper:#0D0D10/);
  assert.match(css, /--sun-terra:#FF5A52/);
  assert.match(read('sw.js'), /couple-pwa-v234/);
});
