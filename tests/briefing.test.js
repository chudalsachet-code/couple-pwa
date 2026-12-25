const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

const load = () => import('../supabase/functions/weekly-briefing/briefing.mjs');

test('the briefing totals hours and pay, including overnight and holiday rates', async () => {
  const { buildBriefing, briefingText } = await load();
  const result = buildBriefing({
    members: [{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Ben' }],
    shifts: [
      { owner_id: 'a', shift_date: '2026-12-28', start_time: '10:00 PM', end_time: '06:00 AM', company: 'Cafe', entry_type: 'Shift' },
      { owner_id: 'b', shift_date: '2026-12-29', start_time: '09:00', end_time: '13:00', company: 'Shop', entry_type: 'Shift' },
      { owner_id: 'b', shift_date: '2026-12-30', start_time: '', end_time: '', company: 'Party', entry_type: 'Event' }
    ],
    shopping: [{ checked: false }, { checked: true }],
    reminders: [{ status: 'pending', remind_at: '2026-12-29T00:00:00Z' }, { status: 'pending', remind_at: '2027-02-01T00:00:00Z' }],
    recurring: [{ description: 'Rent', amount: 1000, next_due: '2027-01-01' }],
    rates: { cafe: { weekday: 20, holiday: 50 } }
  }, { weekStart: '2026-12-28', timeZone: 'Australia/Melbourne', holidays: ['2026-12-28'] });
  assert.deepStrictEqual(result.members, [
    { name: 'Ana', hours: 8, pay: 400, unpriced: 0 },
    { name: 'Ben', hours: 4, pay: 0, unpriced: 1 }
  ]);
  assert.strictEqual(result.bothOff.length, 5);
  assert.strictEqual(result.shopping, 1);
  assert.strictEqual(result.reminders, 1);
  assert.match(briefingText(result), /Ana: 8h, about \$400\.00[\s\S]*Rent \$1,000\.00/);
});

test('the server holiday list matches the app', async () => {
  const { default: server } = await import('../supabase/functions/weekly-briefing/holidays.mjs');
  const window = { APP_CONFIG: {} };
  // A real store, so the chosen region holds whatever time zone the machine is in.
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  vm.runInContext(fs.readFileSync('js/region.js', 'utf8'), vm.createContext({ window, localStorage, Intl, Date }));
  window.Region.set('AU-VIC');
  const app = [];
  for (const d = new Date('2026-01-01T12:00:00Z'); d.getUTCFullYear() < 2029; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    if (window.Region.holidayName(key)) app.push(key);
  }
  assert.deepStrictEqual(server, app);
});

test('the schedule holds no secret values and has a rollback', () => {
  const up = fs.readFileSync('supabase/migrations/20261225070000_weekly_briefing.sql', 'utf8');
  assert.match(up, /vault\.decrypted_secrets/);
  assert.doesNotMatch(up, /eyJ|sb_secret_|https:\/\/[a-z]{20}\.supabase/);
  assert.ok(fs.existsSync('supabase/rollback/20261225070000_weekly_briefing.down.sql'));
});
