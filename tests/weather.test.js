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

test('condition mood by code, temp and day/night', () => {
  const { Weather } = load();
  assert.equal(Weather.condition(0, 24, true), 'sunny');
  assert.equal(Weather.condition(2, 24, true), 'partly');
  assert.equal(Weather.condition(3, 24, true), 'cloudy');
  assert.equal(Weather.condition(61, 18, true), 'rain');
  assert.equal(Weather.condition(95, 18, true), 'storm');
  assert.equal(Weather.condition(73, 0, true), 'snow');
  assert.equal(Weather.condition(45, 10, true), 'fog');
  assert.equal(Weather.condition(0, 18, false), 'night');
  assert.equal(Weather.condition(0, 35, true), 'hot');
  assert.equal(Weather.condition(3, 2, true), 'cold');
});

test('weather gradients blend theme tokens, sunny red; weather card carries mood; today circle has no ring anywhere', () => {
  assert.match(fs.readFileSync(path.join(__dirname,'../themes.css'),'utf8'), /data-weather="sunny"[^}]*#D92B1F[^}]*--sun-terra-fill/);
  const roster = fs.readFileSync(path.join(__dirname, '../js/roster.js'), 'utf8');
  assert.match(roster, /data-weather="\$\{mood\}"/);
  const css = fs.readFileSync(path.join(__dirname, '../themes.css'), 'utf8');
  for (const m of ['sunny','partly','cloudy','rain','storm','snow','fog','night','hot','cold']) {
    assert.ok(css.includes(`.wx[data-weather="${m}"]`), m);
    assert.match(css, new RegExp(`data-weather="${m}"[^}]*color-mix\\(in srgb,[^}]*var\\(--sun-`), m + ' blends theme'); }
  assert.match(css, /cal-day\.is-today\.is-selected \.ad-num \{ box-shadow: none !important/);
  assert.match(css, /has\(\.cal-day\.is-today\.is-selected\) \.slide-pill-circle \{ opacity: 0/);
  const ui = fs.readFileSync(path.join(__dirname, '../ui-refresh.css'), 'utf8');
  assert.doesNotMatch(ui, /is-today\.is-selected \.ad-num \{[^}]*0 0 0 4px/);
});
