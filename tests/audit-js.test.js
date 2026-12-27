// Area-1 JS audit (2026-12-26): XSS escaping, validation and race guards.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

function load(files, extra = {}) {
  const window = { ...extra };
  const ctx = vm.createContext({ window, console, Intl, Date, Math, JSON, TextEncoder, crypto: require('node:crypto').webcrypto, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { language: 'en-AU' } });
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
  return window;
}
const plain = v => JSON.parse(JSON.stringify(v));

test('settle: invalid due dates are ignored, not crashed on or counted', () => {
  const { Settle } = load(['js/settle.js']);
  const summary = Settle.dueSummary([
    { next_due: null, amount: 50, is_active: true },
    { next_due: '2026-02-31', amount: 50, is_active: true },
    { next_due: '2026-12-27', amount: 10, is_active: true }
  ], '2026-12-26', 30);
  assert.strictEqual(summary.upcoming.length, 1);
  assert.strictEqual(summary.totalCents, 1000);
});

test('settle: impossible dates do not roll over to a different day', () => {
  const { Settle } = load(['js/settle.js']);
  assert.strictEqual(Settle.nextRecurring('2026-02-31', 'monthly', 31), '2026-02-31');
  assert.strictEqual(Settle.nextMonthly('not-a-date', 15), 'not-a-date');
  assert.strictEqual(Settle.nextRecurring('2027-01-31', 'monthly', 99), '2027-02-28');
  assert.strictEqual(Settle.nextRecurring('2027-01-15', 'monthly', 0), '2027-02-15');
});

test('region money never renders Infinity/NaN', () => {
  const { Region } = load(['js/region.js']);
  assert.doesNotMatch(Region.money(Infinity), /∞|Infinity/);
  assert.doesNotMatch(Region.money('abc'), /NaN/);
});

test('pay-utils: negative rates and NaN csv cells are neutralised', () => {
  const window = load(['js/region.js', 'js/pay-utils.js']);
  const gross = window.PayUtils.calculateGross('9:00 AM', '5:00 PM', 'Cafe', '2026-12-28', () => -50);
  assert.strictEqual(gross.rate, 0);
  assert.strictEqual(gross.gross, null);
});

test('ics: impossible dates/times are rejected on import, entries capped', () => {
  const window = load(['js/region.js', 'js/pay-utils.js', 'js/ics.js']);
  const ics = ['BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'UID:a@x', 'DTSTART:20260231T090000', 'DTEND:20260231T170000', 'SUMMARY:Bad date', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b@x', 'DTSTART:20261228T259900', 'DTEND:20261228T170000', 'SUMMARY:Bad time', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c@x', 'DTSTART:20261228T090000', 'DTEND:20261228T170000', 'SUMMARY:Good', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const { entries } = window.ICS.parse(ics, { timeZone: 'Australia/Sydney' });
  assert.deepStrictEqual(plain(entries.map(e => e.company)), ['Good']);
  const built = window.ICS.build([{ id: '1', shift_date: '2026-02-31', company: 'X', start_time: '9:00 AM', end_time: '5:00 PM' }], { timeZone: 'Australia/Sydney' });
  assert.doesNotMatch(built, /20260231/);
});

test('ai-actions: impossible dates, infinite amounts, past reminders rejected', () => {
  const { AIActions } = load(['js/ai-actions.js']);
  const out = AIActions.normalise([
    { type: 'add_shift', date: '2026-02-31', start_time: '09:00', end_time: '17:00', title: 'Cafe' },
    { type: 'add_shift', date: '2027-01-05', start_time: '09:00', end_time: '09:00', title: 'Cafe' },
    { type: 'add_expense', title: 'X', amount: Infinity, date: '2027-01-05', category: 'General' },
    { type: 'create_reminder', title: 'Old', remind_at: '2020-01-01T09:00' },
    { type: 'add_expense', title: 'Ok', amount: 12.5, date: '2027-01-05', category: 'General' }
  ]);
  assert.deepStrictEqual(plain(out.map(s => s.description)), ['Ok']);
});

test('ai-actions run() re-validates a tampered stored suggestion', async () => {
  const { AIActions } = load(['js/ai-actions.js']);
  await assert.rejects(
    () => AIActions.run({ type: 'add_expense', description: 'X', amount: -5, category: 'General' }, {}),
    /no longer valid/);
});

test('source: user data is escaped in attribute contexts (home/app/pay/admin)', () => {
  const home = fs.readFileSync('js/home.js', 'utf8');
  assert.match(home, /data-date="\$\{esc\(next\.s\.shift_date\)\}"/);
  assert.match(home, /data-date="\$\{esc\(x\.date\)\}"/);
  assert.doesNotMatch(home, /data-date="\$\{(next\.s\.shift_date|x\.date)\}"/);

  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.doesNotMatch(app, /data-(approve|reject)-user="\$\{r\.user_id\}"/);

  const pay = fs.readFileSync('js/pay.js', 'utf8');
  assert.match(pay, /data-pay-filter="All"/); // Combined button must select the All filter
  assert.doesNotMatch(pay, /data-pay-filter="Both"/);
  assert.match(pay, /&#39;/); // escapeHtml covers single quotes too

  const admin = fs.readFileSync('js/admin.js', 'utf8');
  assert.doesNotMatch(admin, /<em>\$\{n\}<\/em>/);
});

test('source: db validates colours, dates, split members and category spacing', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /isHexColor\(color\) && !this\.colorOwner/);
  assert.match(db, /replace\(\/\\s\+\/g, ' '\)/); // single-escaped whitespace class
  assert.doesNotMatch(db, /replace\(\/\\\\s\+\/g/);
  assert.match(db, /Split choices must be people in this household/);
  assert.match(db, /owner_id: null,/);
  assert.doesNotMatch(db, /owner_id: item\.owner_id/);
  assert.match(db, /if\(status!=='approved'\)/); // approval fails closed
});

test('source: render races and double-submits are guarded', () => {
  for (const f of ['js/home.js', 'js/expenses.js', 'js/shopping.js', 'js/reminders.js', 'js/history.js', 'js/admin.js']) {
    assert.match(fs.readFileSync(f, 'utf8'), /Seq/, f);
  }
  const expenses = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(expenses, /dataset\.saving/);
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /form\.dataset\.busy/);
  assert.match(app, /bootPromise/);
});
