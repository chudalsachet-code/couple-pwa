const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = f => fs.readFileSync(f, 'utf8');

function loadLife() {
  const store = {};
  global.window = { DB: { currentHouseholdId: 'h1', currentUser: { id: 'u1' }, currentPersonName: 'Me' },
    Region: { money: v => '$' + Number(v).toFixed(2) }, UI: { sheet: () => ({ open() {} }) } };
  global.document = { addEventListener() {}, querySelector: () => null, createElement: () => ({}) };
  global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  eval(read('js/life.js'));
  return global.window.LifeView;
}

test('v209 organised: grouped More, bottom 6, life in own pages', () => {
  const html = read('index.html');
  for (const g of ['Money', 'Home', 'Fun', 'Settings']) assert.match(html, new RegExp('more-group">' + g));
  assert.equal((html.match(/class="nav-item/g) || []).length, 6);
  assert.match(html, /js\/life\.js/);
  assert.match(read('js/expenses.js'), /LifeView\?\.billsHtml/);
  assert.match(read('js/shopping.js'), /LifeView\?\.shopHtml/);
  assert.match(read('js/reminders.js'), /LifeView\?\.alertsHtml/);
  assert.match(read('js/roster.js'), /LifeView\?\.rosterHtml/);
  assert.match(read('js/home.js'), /LifeView\?\.homeHtml/);
  assert.match(read('sw.js'), /couple-pwa-v209/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v209'/);
});

test('life maths: goals, budgets 80%, expiry, free overlap, weekly', () => {
  const L = loadLife();
  assert.equal(L.goalPct({ saved: 62, target: 100 }), 62);
  assert.equal(L.budgetState(79, 100).warn, false);
  assert.equal(L.budgetState(80, 100).warn, true);
  assert.equal(L.budgetState(101, 100).over, true);
  assert.equal(L.expiryState('2026-12-29', '2026-12-28').soon, true);
  assert.equal(L.expiryState('2026-12-27', '2026-12-28').expired, true);
  const free = L.freeOverlap(
    [{ shift_date: '2026-12-28', entry_type: 'Shift' }, { shift_date: '2026-12-30', entry_type: 'Shift' }],
    '2026-12-28', '2026-12-30');
  assert.deepEqual(free, ['2026-12-29']);
  const s = L.weeklySummary(
    [{ spent_on: '2026-12-27', amount: 50 }, { spent_on: '2026-12-01', amount: 999 }],
    [{ description: 'Rent', next_due: '2027-01-05', amount: 100 }],
    [{ saved: 200 }], '2026-12-28');
  assert.equal(s.spent, 50); assert.equal(s.saved, 200); assert.equal(s.next.name, 'Rent');
  assert.ok(L.DATE_IDEAS.length >= 10);
});

test('receipt photo never stored, sections collapsed, 3-box rule', () => {
  const src = read('js/life.js');
  assert.match(src, /Photo not saved anywhere/);
  assert.match(src, /imagePart\.inlineData\.data = ''/);
  assert.doesNotMatch(src, /localStorage\.setItem\([^)]*photo/i);
  assert.match(src, /data-life-toggle/);
  const css = read('themes.css');
  assert.match(css, /\.life-3box > div:first-child \{ text-align: left/);
  assert.match(css, /\.life-3box > div:nth-child\(2\) \{ text-align: center/);
  assert.match(css, /\.life-3box > div:nth-child\(3\) \{ text-align: right/);
  assert.match(read('desktop.css'), /min-width: 700px\) and \(max-width: 899px\)[\s\S]*life-form/);
  assert.match(read('supabase/migrations/20261228180000_life_features.sql'), /enable row level security/);
});
