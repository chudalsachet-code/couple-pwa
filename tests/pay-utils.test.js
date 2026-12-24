'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/pay-utils.js'), 'utf8');
const regionSource = fs.readFileSync(path.join(__dirname, '../js/region.js'), 'utf8');
const sandbox = { window: { APP_CONFIG: { TIME_ZONE: 'Australia/Melbourne' } } };
vm.runInNewContext(regionSource, sandbox);
vm.runInNewContext(source, sandbox);
const { findOverlaps, getDayType, parseTimeMinutes, parseLocalDateTime } = sandbox.window.PayUtils;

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
  const candidate = shift('candidate', 'Asha', '2026-12-23', '9:00 AM', '1:00 PM');
  const existing = shift('existing', 'Asha', '2026-12-23', '12:00 PM', '4:00 PM');
  const conflicts = findOverlaps([candidate, existing]);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].first.id, 'candidate');
  assert.equal(conflicts[0].second.id, 'existing');
});

test('findOverlaps treats adjacent shifts as non-overlapping', () => {
  const candidate = shift('candidate', 'Asha', '2026-12-23', '9:00 AM', '1:00 PM');
  const existing = shift('existing', 'Asha', '2026-12-23', '1:00 PM', '5:00 PM');

  assert.equal(findOverlaps([candidate, existing]).length, 0);
});

test('findOverlaps detects an overnight shift crossing into the next day', () => {
  const candidate = shift('candidate', 'Asha', '2026-12-23', '10:00 PM', '6:00 AM');
  const existing = shift('existing', 'Asha', '2026-12-24', '5:00 AM', '9:00 AM');
  const conflicts = findOverlaps([candidate, existing]);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].second.id, 'existing');
});

test('findOverlaps does not report overlaps between different people', () => {
  const first = shift('first', 'Asha', '2026-12-23', '9:00 AM', '1:00 PM');
  const second = shift('second', 'Riley', '2026-12-23', '12:00 PM', '4:00 PM');

  assert.equal(findOverlaps([first, second]).length, 0);
});

test('findOverlaps ignores events and all-day entries', () => {
  const work = shift('work', 'Asha', '2026-12-23', '9:00 AM', '5:00 PM');
  const event = shift('event', 'Asha', '2026-12-23', '10:00 AM', '11:00 AM', 'Event');
  const allDay = shift('all-day', 'Asha', '2026-12-23', '', '', 'Personal');

  assert.equal(findOverlaps([work, event, allDay]).length, 0);
});

test('findOverlaps ignores invalid times and dates', () => {
  const valid = shift('valid', 'Asha', '2026-12-23', '9:00 AM', '5:00 PM');
  const invalidTime = shift('invalid-time', 'Asha', '2026-12-23', '25:00', '26:00');
  const invalidDate = shift('invalid-date', 'Asha', 'not-a-date', '10:00 AM', '11:00 AM');

  assert.equal(findOverlaps([valid, invalidTime, invalidDate]).length, 0);
});

test('getDayType recognises published Victorian public holidays in 2028', () => {
  const holidays = [
    '2028-01-01', '2028-01-03', '2028-01-26', '2028-03-13',
    '2028-04-14', '2028-04-15', '2028-04-16', '2028-04-17',
    '2028-04-25', '2028-06-12', '2028-11-07', '2028-12-25', '2028-12-26'
  ];
  for (const date of holidays) assert.equal(getDayType(date), 'holiday', date);
  assert.equal(getDayType('2028-01-02'), 'weekend');
});

test('12-hour times reject zero and values above twelve', () => {
  assert.equal(parseTimeMinutes('0:30 AM'), null);
  assert.equal(parseTimeMinutes('13:30 PM'), null);
  assert.equal(parseTimeMinutes('12:30 AM'), 30);
  assert.equal(parseTimeMinutes('12:30 PM'), 750);
});

test('AI reminder wall times resolve using the household time zone daylight saving rules', () => {
  assert.equal(parseLocalDateTime('2026-12-24T08:30').toISOString(), '2026-12-23T21:30:00.000Z');
  assert.equal(parseLocalDateTime('2026-06-24T08:30').toISOString(), '2026-06-23T22:30:00.000Z');
  assert.equal(parseLocalDateTime('2026-12-24T08:30:00+10:00').toISOString(), '2026-12-23T22:30:00.000Z');
  assert.throws(() => parseLocalDateTime('2026-10-04T02:30'), /daylight saving/i);
});


test('AI reminder explicit-offset timestamps reject impossible calendar and clock fields', () => {
  assert.throws(() => parseLocalDateTime('2026-02-30T08:30+11:00'), /valid reminder date and time/i);
  assert.throws(() => parseLocalDateTime('2026-13-01T08:30+11:00'), /valid reminder date and time/i);
  assert.throws(() => parseLocalDateTime('2026-02-28T25:30+11:00'), /valid reminder date and time/i);
  assert.throws(() => parseLocalDateTime('2026-02-28T08:30+24:00'), /valid reminder date and time/i);
});
