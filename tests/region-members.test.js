'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function load(files, timeZone) {
  const local = new Map();
  const sandbox = {
    window: { APP_CONFIG: { TIME_ZONE: timeZone } },
    localStorage: {
      getItem: key => local.has(key) ? local.get(key) : null,
      setItem: (key, value) => local.set(key, String(value)),
      removeItem: key => local.delete(key)
    },
    console
  };
  for (const file of files) vm.runInNewContext(read(file), sandbox);
  return sandbox.window;
}

test('holidays follow the region setting, not a hard-coded country', () => {
  const { Region } = load(['js/region.js'], 'Europe/London');
  assert.equal(Region.id(), 'NONE');
  assert.equal(Region.holidayName('2026-12-25'), '');
  Region.set('AU-VIC');
  assert.equal(Region.holidayName('2026-12-25'), 'Christmas Day');
  assert.equal(Region.currency(), 'AUD');
});

test('devices on Australian time keep the Victorian holidays by default', () => {
  assert.equal(load(['js/region.js'], 'Australia/Melbourne').Region.id(), 'AU-VIC');
});

test('no member name is assumed before sign-in resolves', () => {
  const { DB } = load(['js/db.js'], 'UTC');
  assert.equal(DB.currentPersonName, '');
});

test('reminders for the whole household accept All and keep the stored value', async () => {
  const { DB } = load(['js/db.js'], 'UTC');
  for (const value of ['All', 'everyone', 'BOTH']) {
    assert.equal(await DB.validateHouseholdPersonName(value, { allowBoth: true }), 'both');
  }
});

test('the roster and pay filters use All and no personal names remain in app code', () => {
  for (const file of ['js/roster.js', 'js/pay.js']) assert.match(read(file), /filterPerson: 'All'/);
  const app = ['index.html', 'styles.css', 'ios.css', 'roster-refresh.css', 'home.css', ...fs.readdirSync(path.join(__dirname, '../js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
  for (const file of app) assert.doesNotMatch(read(file), /sachet|sandhya|--p2\b|'Both'/, file);
});
