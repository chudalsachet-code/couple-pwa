const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(f, 'utf8');

function loadPremium() {
  const store = {};
  global.window = { DB: { currentHouseholdId: 'h1', currentUser: { id: 'u1' }, currentPersonName: 'Sachet' },
    Region: { money: v => '$' + Number(v).toFixed(2) }, addEventListener() {}, dispatchEvent() {} };
  global.document = { readyState: 'complete', hidden: false, addEventListener() {},
    querySelector: () => null, querySelectorAll: () => [],
    documentElement: { dataset: {}, classList: { toggle() {} } }, body: {} };
  global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  global.MutationObserver = class { observe() {} };
  global.navigator = { onLine: true };
  eval(read('js/premium.js'));
  return global.window.Premium;
}

test('v214 premium maths: safe, usuals, defaults, contrast, backup, activity', () => {
  const P = loadPremium();
  const s = P.safeToSpend({ income: 2000, spentSince: 500, billsDue: 800, payday: '2027-01-04', now: '2026-12-28' });
  assert.equal(s.safe, 700); assert.equal(s.daysLeft, 8); assert.equal(s.perDay, 87.5); assert.equal(s.ok, true);
  assert.equal(P.safeToSpend({ income: 100, spentSince: 200, billsDue: 0, payday: '2026-12-29', now: '2026-12-28' }).ok, false);
  const u = P.usuals(
    [{ description: 'Groceries', category: 'Food', amount: 80 }, { description: 'Groceries', category: 'Food', amount: 100 },
     { description: 'Fuel', category: 'Car', amount: 60 }],
    [{ company: 'Opal', start_time: '7:00 AM', end_time: '3:00 PM', entry_type: 'Shift' }],
    { Milk: 4 });
  assert.equal(u[0].label, 'Groceries'); assert.equal(u[0].amount, 100);
  assert.ok(u.some(x => x.kind === 'shop' && x.label === 'Milk'));
  assert.ok(u.some(x => x.kind === 'shift' && x.company === 'Opal'));
  const d = P.defaultsFrom(
    [{ description: 'Groceries', category: 'Food', amount: 90 }, { description: 'Groceries', category: 'Food', amount: 70 }],
    [{ company: 'Opal', start_time: '7:00 AM', end_time: '3:00 PM', entry_type: 'Shift' }]);
  assert.equal(d.category, 'Food'); assert.equal(d.amounts.groceries, 90); assert.equal(d.company, 'Opal');
  assert.ok(P.contrastRatio('#000000', '#ffffff') > 20);
  assert.equal(P.contrastRatio('#ffffff', '#ffffff'), 1);
  assert.equal(P.validateBackup({ app: 'couple-pwa', household: { shifts: [1], expenses: [1, 2] }, life: {} }).ok, true);
  assert.equal(P.validateBackup({ app: 'nope' }).ok, false);
  const act = P.partnerActivity([{ message: 'Sandhya added Milk' }, { message: 'Sachet added Fuel' }], 'Sachet');
  assert.equal(act.length, 1); assert.match(act[0].message, /Sandhya/);
});

test('v214 wiring: sync, undo 10s, cached Today, settings, hide, backup', () => {
  const js = read('js/premium.js'), css = read('redesign.css');
  assert.match(js, /10000/); assert.match(js, /rd-undo/);
  assert.match(js, /deleteExpense/); assert.match(js, /markRecurringPaid/);
  assert.match(read('js/life.js'), /Premium\?\.undo/);
  assert.match(js, /flushQueue/); assert.match(js, /pullSync\?\.\(true\)/);
  assert.match(js, /visibilitychange/); assert.match(js, /60000/);
  assert.match(read('js/db.js'), /life_state: 'life'/);
  assert.match(read('js/home.js'), /today_cache/);
  assert.doesNotMatch(read('js/home.js'), /Loading your day/);
  assert.match(js, /App settings/); assert.match(js, /data-rd-show/);
  assert.match(js, /exportHousehold/); assert.match(js, /Restore/);
  assert.match(css, /data-text-size="large"/); assert.match(css, /rd-contrast/);
  assert.match(read('index.html'), /js\/premium\.js/);
  assert.match(read('sw.js'), /premium\.js/);
  assert.match(read('sw.js'), /couple-pwa-v217/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v217'/);
  assert.equal((read('index.html').match(/class="nav-item/g) || []).length, 6);
});

test('v214 screenshot fixes: readable usuals, small partner, income fallback, icons', () => {
  const css = read('redesign.css'), prem = read('js/premium.js'), home = read('js/home.js'), icons = read('js/icons.js');
  assert.match(css, /\.rd-usual\{background:color-mix[^}]*color:var\(--sun-ink/);
  assert.match(css, /\.rd-activity-msg\{font-size:16px!important[^}]*-webkit-line-clamp:2/);
  assert.match(css, /\.tab-view\{padding-bottom:calc\(190px/);
  assert.match(prem, /friendlyMsg\(latest\.message\)/);
  assert.match(prem, /localIncome\(\)/);
  assert.doesNotMatch(prem, /!payday\)\n      return `<section class="card rd-safe">/);
  assert.match(home, /icon\('utensils', 22\)[^<]*<\/span>Food/);
  assert.match(home, /item\('ai', 'chat', 'Ask AI'\)/);
  assert.match(icons, /utensils:/);
  assert.match(read('sw.js'), /couple-pwa-v217/);
});

test('v214 alerts: compact deduped reminders, friendly date, bottom clearance', () => {
  const rem = read('js/reminders.js'), css = read('redesign.css');
  assert.match(rem, /dedupeReminders\(rows\.filter/);
  assert.match(rem, /weekday:'short',day:'numeric',month:'short'/);
  assert.match(rem, /reminder-amt/);
  assert.match(css, /#view-reminders\{padding-bottom:calc\(210px/);
  assert.match(css, /\.reminder-top\{display:flex;justify-content:space-between/);
});
