'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/weather.js'), 'utf8');

function load({ deny = false } = {}) {
  const local = new Map();
  const session = new Map();
  const calls = { position: 0, fetch: 0 };
  const sandbox = {
    window: {},
    localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, v), removeItem: k => local.delete(k) },
    sessionStorage: { getItem: k => session.get(k) ?? null, setItem: (k, v) => session.set(k, v), removeItem: k => session.delete(k) },
    navigator: {
      geolocation: { getCurrentPosition: (ok, fail) => { calls.position++; deny ? fail({ code: 1 }) : ok({ coords: { latitude: -38.4321, longitude: 145.8234 } }); } },
      permissions: { query: async () => ({ state: 'granted' }) }
    },
    fetch: async (url) => { calls.fetch++;
      if (String(url).includes('nominatim')) return { ok: true, json: async () => ({ address: { house_number: '12', road: 'Example Street', suburb: 'Frankston', city: 'Melbourne', state: 'Victoria' } }) };
      return { ok: true, json: async () => ({ timezone: 'Australia/Melbourne', daily: { time: ['2026-12-25'], weather_code: [0] } }) }; }
  };
  vm.runInNewContext(source, sandbox);
  return { Weather: sandbox.window.Weather, calls, local, session };
}

test('a forecast is reused for 30 minutes without asking for location again', async () => {
  const { Weather, calls, local, session } = load();
  const first = await Weather.load({ now: 1000 });
  assert.equal(first.place.key, '-38.43,145.82');
  assert.equal(first.place.line1, '12 Example Street');
  assert.equal(first.place.line2, 'Frankston, VIC');
  assert.equal(JSON.parse(session.get('couple_pwa_weather_place')).line1, '12 Example Street');
  assert.doesNotMatch(local.get('couple_pwa_weather'), /38\.4321|145\.8234/, 'exact coordinates are never stored');
  await Weather.load({ now: 1000 + Weather.TTL - 1 });
  assert.deepEqual(calls, { position: 1, fetch: 2 }); // forecast + one reverse geocode, then cached
  await Weather.load({ now: 1000 + Weather.TTL });
  assert.deepEqual(calls, { position: 1, fetch: 3 }); // forecast only; place from session cache
  assert.equal(JSON.parse(local.get('couple_pwa_weather')).key, '-38.43,145.82');
});

test('a blocked permission is remembered until the person retries', async () => {
  const { Weather, calls } = load({ deny: true });
  await assert.rejects(Weather.load(), error => error.denied === true);
  await assert.rejects(Weather.load(), error => error.denied === true);
  assert.equal(calls.position, 1);
  await assert.rejects(Weather.load({ manual: true }));
  assert.equal(calls.position, 2);
});

test('timezone fallback place needs no coordinates', () => {
  const { Weather } = load();
  const fallback = Weather.timezonePlace('Australia/Melbourne');
  assert.equal(fallback.line1, 'Melbourne');
  assert.equal(fallback.line2, 'VIC');
  assert.equal(Weather.timezonePlace(''), null);
});
