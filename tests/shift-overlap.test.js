'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const sandbox = { window: { APP_CONFIG: {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console };
vm.runInNewContext(read('js/pay-utils.js'), sandbox);
vm.runInNewContext(read('js/db.js'), sandbox);
const { PayUtils, DB } = sandbox.window;

const shift = (id, date, start, end, entry_type = 'Shift') => ({ id, person: 'Asha', shift_date: date, start_time: start, end_time: end, entry_type });
// Both orders, so it never matters which shift was saved first.
const clashes = (a, b) => {
  const forward = PayUtils.findOverlaps([a, b]).length;
  assert.equal(PayUtils.findOverlaps([b, a]).length, forward);
  return forward === 1;
};
const night = shift('night', '2026-12-31', '10:00 PM', '6:00 AM');

test('an overnight shift clashes with an early start the next day', () => {
  assert.ok(clashes(night, shift('early', '2027-01-01', '5:00 AM', '9:00 AM')));
});

test('a shift starting as the overnight one ends is allowed', () => {
  assert.ok(!clashes(night, shift('morning', '2027-01-01', '6:00 AM', '2:00 PM')));
});

test('two overnight shifts clash on the same night and not on consecutive nights', () => {
  assert.ok(clashes(night, shift('later', '2026-12-31', '11:00 PM', '7:00 AM')));
  assert.ok(!clashes(night, shift('next', '2027-01-01', '10:00 PM', '6:00 AM')));
});

test('split shifts on one day are allowed unless they overlap', () => {
  const am = shift('am', '2026-12-23', '6:00 AM', '10:00 AM');
  assert.ok(!clashes(am, shift('pm', '2026-12-23', '4:00 PM', '8:00 PM')));
  assert.ok(clashes(am, shift('mid', '2026-12-23', '9:30 AM', '12:00 PM')));
});

test('saving ignores events and checks a candidate the day before an existing shift', async () => {
  DB.listShifts = async () => [
    shift('early', '2027-01-01', '5:00 AM', '9:00 AM'),
    shift('party', '2026-12-31', '10:00 PM', '11:00 PM', 'Event')
  ];
  await assert.rejects(DB.assertNoShiftOverlap(night), /Shift conflict/);
  await DB.assertNoShiftOverlap(shift('evening', '2026-12-31', '10:00 PM', '5:00 AM'));
});
