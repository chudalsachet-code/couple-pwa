'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/weather.js'), 'utf8');

function load({ deny = false, timeout = false, unsupported = false, offline = false, address = { suburb: 'Fitzroy', city: 'Melbourne', state: 'Victoria', country: 'Australia' } } = {}) {
  const local = new Map();
  const calls = { position: 0, fetch: 0, geocode: 0 };
  const sandbox = {
    window: {},
    URLSearchParams,
    localStorage: { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, v), removeItem: k => local.delete(k) },
    navigator: {
      geolocation: unsupported ? null : { getCurrentPosition: (ok, fail) => { calls.position++; deny ? fail({ code: 1 }) : timeout ? fail({ code: 3 }) : ok({ coords: { latitude: -38.4321, longitude: 145.8234 } }); } },
      permissions: { query: async () => ({ state: 'granted' }) }
    },
    fetch: async url => {
      if (offline) throw new Error('Network unavailable');
      if (String(url).includes('nominatim.openstreetmap.org')) {
        calls.geocode++;
        return { ok: true, json: async () => ({ address }) };
      }
      calls.fetch++;
      return { ok: true, json: async () => ({ daily: { time: ['2026-12-25'], weather_code: [0] } }) };
    }
  };
  vm.runInNewContext(source, sandbox);
  return { Weather: sandbox.window.Weather, calls, local };
}

test('a forecast is reused for 30 minutes without asking for location again', async () => {
  const { Weather, calls, local } = load();
  await Weather.load({ now: 1000 });
  await Weather.load({ now: 1000 + Weather.TTL - 1 });
  assert.deepEqual(calls, { position: 1, fetch: 1, geocode: 1 });
  await Weather.load({ now: 1000 + Weather.TTL });
  assert.deepEqual(calls, { position: 1, fetch: 2, geocode: 1 });
  assert.equal(JSON.parse(local.get('couple_pwa_weather')).key, '-38.43,145.82');
  assert.equal(JSON.parse(local.get('couple_pwa_weather')).place, 'Fitzroy, Melbourne, Victoria, Australia');
});

test('a blocked permission is remembered until the person retries', async () => {
  const { Weather, calls } = load({ deny: true });
  await assert.rejects(Weather.load(), error => error.denied === true);
  await assert.rejects(Weather.load(), error => error.denied === true);
  assert.equal(calls.position, 1);
  await assert.rejects(Weather.load({ manual: true }));
  assert.equal(calls.position, 2);
  assert.equal(calls.geocode, 0);
});


test('reverse geocoding prefers neighbourhood-level names over the city', async () => {
  const { Weather } = load({ address: { neighbourhood: 'Northcote', town: 'Darebin', city: 'Melbourne', state: 'Victoria', country: 'Australia' } });
  const result = await Weather.load({ now: 5000 });
  assert.equal(result.place, 'Northcote, Melbourne, Victoria, Australia');
});

test('a geolocation timeout falls back to the last cached forecast without marking permission denied', async () => {
  const first = load();
  await first.Weather.load({ now: 1000 });
  const timedOut = load({ timeout: true });
  timedOut.local.set('couple_pwa_weather', first.local.get('couple_pwa_weather'));
  const result = await timedOut.Weather.load({ manual: true, now: 2000 });
  assert.equal(result.place, 'Fitzroy, Melbourne, Victoria, Australia');
  assert.equal(JSON.stringify(result.days), JSON.stringify(JSON.parse(first.local.get('couple_pwa_weather')).days));
  assert.equal(timedOut.local.get('roster_weather_denied'), undefined);
});

test('an offline forecast refresh keeps the previous cached forecast', async () => {
  const first = load();
  await first.Weather.load({ now: 1000 });
  const offline = load({ offline: true });
  offline.local.set('couple_pwa_weather', first.local.get('couple_pwa_weather'));
  const result = await offline.Weather.load({ manual: true, now: 1000 + first.Weather.TTL + 1 });
  assert.equal(result.place, 'Fitzroy, Melbourne, Victoria, Australia');
  assert.equal(JSON.stringify(result.days), JSON.stringify(JSON.parse(first.local.get('couple_pwa_weather')).days));
});


test('unsupported geolocation is surfaced as a location-permission fallback, not a silent off state', async () => {
  const { Weather } = load({ unsupported: true });
  await assert.rejects(Weather.load(), error => error.denied === true && /does not support location/i.test(error.message));
});

test('suburb reverse-geocoding falls back to locality and then town/city', async () => {
  const { Weather } = load({ address: { locality: 'Carlton', city: 'Melbourne', state: 'Victoria', country: 'Australia' } });
  const result = await Weather.load({ now: 7000 });
  assert.equal(result.place, 'Carlton, Melbourne, Victoria, Australia');
});
