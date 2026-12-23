'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/pay-utils.js'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox);
const { findOverlaps } = sandbox.window.PayUtils;

function shift(id, person, date, start, end, entryType = 'Shift') {
  return {
    id,
    person,
    shift_date: date,
    start_time: start,
    end_time: end,
    entry_type: entryType
  };
}

test('findOverlaps detects an overlap for the same person on the same day', () => {
  const candidate = shift('candidate', 'Sachet', '2026-12-23', '9:00 AM', '1:00 PM');
  const existing = shift('existing', 'Sachet', '2026-12-23', '12:00 PM', '4:00 PM');
  const conflicts = findOverlaps([candidate, existing]);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].first.id, 'candidate');
  assert.equal(conflicts[0].second.id, 'existing');
});

test('findOverlaps treats adjacent shifts as non-overlapping', () => {
  const candidate = shift('candidate', 'Sachet', '2026-12-23', '9:00 AM', '1:00 PM');
  const existing = shift('existing', 'Sachet', '2026-12-23', '1:00 PM', '5:00 PM');

  assert.equal(findOverlaps([candidate, existing]).length, 0);
});

test('findOverlaps detects an overnight shift crossing into the next day', () => {
  const candidate = shift('candidate', 'Sachet', '2026-12-23', '10:00 PM', '6:00 AM');
  const existing = shift('existing', 'Sachet', '2026-12-24', '5:00 AM', '9:00 AM');
  const conflicts = findOverlaps([candidate, existing]);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].second.id, 'existing');
});

test('findOverlaps does not report overlaps between different people', () => {
  const first = shift('first', 'Sachet', '2026-12-23', '9:00 AM', '1:00 PM');
  const second = shift('second', 'Sandhya', '2026-12-23', '12:00 PM', '4:00 PM');

  assert.equal(findOverlaps([first, second]).length, 0);
});

test('findOverlaps ignores events and all-day entries', () => {
  const work = shift('work', 'Sachet', '2026-12-23', '9:00 AM', '5:00 PM');
  const event = shift('event', 'Sachet', '2026-12-23', '10:00 AM', '11:00 AM', 'Event');
  const allDay = shift('all-day', 'Sachet', '2026-12-23', '', '', 'Personal');

  assert.equal(findOverlaps([work, event, allDay]).length, 0);
});

test('findOverlaps ignores invalid times and dates', () => {
  const valid = shift('valid', 'Sachet', '2026-12-23', '9:00 AM', '5:00 PM');
  const invalidTime = shift('invalid-time', 'Sachet', '2026-12-23', '25:00', '26:00');
  const invalidDate = shift('invalid-date', 'Sachet', 'not-a-date', '10:00 AM', '11:00 AM');

  assert.equal(findOverlaps([valid, invalidTime, invalidDate]).length, 0);
});
