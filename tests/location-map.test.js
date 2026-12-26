const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('member_locations migration: RLS owner-only read, own-row write', () => {
  const sql = read('supabase/migrations/20261226220000_member_locations.sql');
  assert.match(sql, /create table if not exists public\.member_locations/);
  assert.match(sql, /user_id uuid primary key references auth\.users/);
  assert.match(sql, /enable row level security/);
  // Owner select: household admin + sharer still a member
  assert.match(sql, /hm\.role = 'admin'/);
  assert.match(sql, /hm\.user_id = member_locations\.user_id/);
  // Own-row insert/update/delete with household membership check
  assert.match(sql, /for insert[\s\S]*user_id = \(select auth\.uid\(\)\)[\s\S]*is_household_member\(household_id\)/);
  assert.match(sql, /for update[\s\S]*user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /for delete[\s\S]*user_id = \(select auth\.uid\(\)\)/);
  assert.match(sql, /account_active_guard/);
  assert.match(sql, /revoke all on public\.member_locations from public, anon, authenticated/);
  assert.match(sql, /grant select, insert, update, delete on public\.member_locations to authenticated/);
  assert.match(read('supabase/rollback/20261226220000_member_locations.down.sql'), /drop table if exists public\.member_locations/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'docs/APPLY_LOCATION_MAP.md')));
});

test('location helpers: throttle, distance, owner gate, time ago', () => {
  const src = read('js/location.js');
  const sandbox = { window: {}, document: { addEventListener() {}, querySelector: () => null, hidden: false }, navigator: {}, localStorage: { getItem: () => null } };
  new Function('window', 'document', 'navigator', 'localStorage', src)(sandbox.window, sandbox.document, sandbox.navigator, sandbox.localStorage);
  const L = sandbox.window.LocationShare;
  const base = { lat: -33.8688, lng: 151.2093, at: 100000 };
  assert.equal(L.shouldSend(null, base, base.at), true);
  assert.equal(L.shouldSend(base, base, base.at + 5000), false);
  assert.equal(L.shouldSend(base, base, base.at + 30000), true);
  assert.equal(L.shouldSend(base, { lat: base.lat + 0.001, lng: base.lng }, base.at + 16000), true); // ~111m after 15s
  assert.equal(L.shouldSend(base, { lat: base.lat + 0.001, lng: base.lng }, base.at + 5000), false);
  assert.ok(L.distanceM(base, { lat: base.lat + 0.001, lng: base.lng }) > 100);
  assert.equal(L.isOwner([{ user_id: 'a', role: 'admin' }, { user_id: 'b', role: 'member' }], 'a'), true);
  assert.equal(L.isOwner([{ user_id: 'a', role: 'admin' }], 'b'), false);
  assert.equal(L.timeAgo(new Date(0).toISOString(), 30000), 'just now');
  assert.equal(L.timeAgo(new Date(0).toISOString(), 5 * 60000), '5m ago');
});

test('family map UI: toggle, owner button, leaflet SRI, graceful not-set-up', () => {
  const html = read('index.html');
  assert.match(html, /data-location-toggle/);
  assert.match(html, /Only household owner can see/);
  assert.match(html, /data-open-location hidden/);
  assert.match(html, /id="view-location"/);
  assert.match(html, /js\/location\.js/);
  const js = read('js/location.js');
  assert.match(js, /watchPosition/);
  assert.match(js, /clearWatch/);
  assert.match(js, /\.delete\(\)\.eq\('user_id'/);
  assert.match(js, /leaflet@1\.9\.4/);
  assert.match(js, /integrity = 'sha256-/);
  assert.match(js, /tile\.openstreetmap\.org/);
  assert.match(js, /No one sharing yet/);
  assert.match(js, /Not set up yet/);
  assert.match(js, /only for the household owner/);
  assert.match(read('sw.js'), /couple-pwa-v92/);
  assert.match(read('sw.js'), /js\/location\.js/);
});
