'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const sandbox = { window: { APP_CONFIG: { TIME_ZONE: 'Australia/Melbourne' } } };
vm.runInNewContext(read('js/region.js'), sandbox);
vm.runInNewContext(read('js/pay-utils.js'), sandbox);
const { PayUtils } = sandbox.window;

test('All shows every member and a name shows only that member', () => {
  const rows = [{ person: 'Asha' }, { person: 'Riley' }, { person: 'Sam' }];
  assert.equal(rows.filter(r => PayUtils.matchesPerson(r, 'All')).length, 3);
  assert.deepEqual(rows.filter(r => PayUtils.matchesPerson(r, 'Riley')), [rows[1]]);
});

test('pay uses the rate for a weekday, weekend, public holiday and overnight shift', () => {
  const rates = { weekday: 30, weekend: 40, holiday: 60 };
  const gross = (start, end, date) => PayUtils.calculateGross(start, end, 'Cafe', date, (_, type) => rates[type]);
  assert.equal(gross('9:00 AM', '5:00 PM', '2026-12-23').gross, 240);
  assert.equal(gross('9:00 AM', '5:00 PM', '2026-12-19').gross, 320);
  assert.equal(gross('9:00 AM', '5:00 PM', '2026-12-25').gross, 480);
  // An overnight shift is paid at the rate of the day it starts.
  const night = gross('10:00 PM', '6:00 AM', '2026-12-24');
  assert.deepEqual([night.hours, night.dayType, night.gross], [8, 'weekday', 240]);
});

test('dates are shown day-month-year', () => {
  for (const file of ['js/roster.js', 'js/pay.js']) {
    const fn = read(file).match(/function formatDateAU\(value\) \{[^\n]*\}/)[0];
    const formatDateAU = vm.runInNewContext(`(${fn})`);
    assert.equal(formatDateAU('2026-12-05'), '05-12-2026', file);
    assert.equal(formatDateAU(''), '', file);
  }
});

test('notification links stay inside the app folder', () => {
  const scope = 'https://example.github.io/couple-pwa/';
  const worker = { self: { addEventListener() {}, registration: { scope }, location: { origin: 'https://example.github.io' } }, URL };
  vm.runInNewContext(read('sw.js'), worker);
  assert.equal(worker.resolveTarget('/?tab=reminders'), `${scope}?tab=reminders`);
  assert.equal(worker.resolveTarget('./'), scope);
  assert.equal(worker.resolveTarget('https://elsewhere.example/x'), scope);
});

test('every script the page loads is precached for offline use', () => {
  const scripts = [...read('index.html').matchAll(/<script src="(\.\/js\/[^"]+)"/g)].map(m => m[1]);
  const worker = read('sw.js');
  for (const script of scripts) assert.ok(worker.includes(`'${script}'`), script);
});
