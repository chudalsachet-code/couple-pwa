'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), test = require('node:test'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// Exact Sachet scenario: Rose Lodge pill (blue) selected for a second
// shift Tue 19 Jan 3-8pm, error said colour already used by "Yo".
// Saved colours are polluted with yo=blue (copied from a non-shift entry).
const store = { couple_pwa_guest_unassigned_company_colors: JSON.stringify({ yo: '#2563eb', 'rose lodge': '#2563eb', opal: '#ea580c', 'gas station': '#dc2626' }) };
const sb = { window: { APP_CONFIG: {} }, localStorage: { getItem: k => store[k] ?? null, setItem(k, v) { store[k] = v; }, removeItem(k) { delete store[k]; } }, console };
vm.runInNewContext(read('js/pay-utils.js'), sb); vm.runInNewContext(read('js/db.js'), sb);
const { DB } = sb.window;
const BLUE = '#2563eb';
const base = [
  { person: 'Sachet', entry_type: 'Shift', company: 'Rose Lodge', color: BLUE, shift_date: '2027-01-19', start_time: '7:00 AM', end_time: '2:00 PM' },
  { person: 'Sachet', entry_type: 'Shift', company: 'Gas Station', color: '#dc2626', shift_date: '2027-01-18' },
  { person: 'Sachet', entry_type: 'Shift', company: 'Opal', color: '#ea580c', shift_date: '2027-01-17' },
];
const yoEvent = [...base,
  { person: 'Sachet', entry_type: 'Event', company: 'Yo', color: BLUE, shift_date: '2027-01-10' },
  { person: 'Sachet', entry_type: 'Personal', company: 'Yo', color: BLUE, shift_date: '2027-01-11' }];
const yoShift = [...base, { person: 'Sachet', entry_type: 'Shift', company: 'Yo', color: BLUE, shift_date: '2027-01-10' }];

test('Yo event/personal + saved colour never blocks existing Rose Lodge', () => {
  const d = DB.companyColorDecision('Rose Lodge', BLUE, yoEvent);
  assert.equal(d.existing, true); assert.equal(d.block, false); assert.equal(d.clash, null);
});
test('Yo as a real work shift: existing Rose Lodge warns, never blocks', () => {
  const d = DB.companyColorDecision('Rose Lodge', BLUE, yoShift);
  assert.equal(d.existing, true); assert.equal(d.block, false); assert.equal(d.warn, true); assert.equal(d.clash.name, 'Yo');
  const edit = DB.companyColorDecision('Rose Lodge', BLUE, yoShift, 'Rose Lodge');
  assert.equal(edit.block, false); assert.equal(edit.warn, true);
});
test('only brand-new company choosing taken colour is blocked', () => {
  assert.equal(DB.companyColorDecision('New Co', BLUE, yoShift).block, true);
  assert.equal(DB.companyColorDecision('New Co', BLUE, yoEvent.filter(x => x.company !== 'Rose Lodge')).block, false); // Yo event/saved alone owns nothing
  assert.equal(DB.companyColorDecision('New Co', '#16a34a', yoShift).block, false);
  // Renaming Rose Lodge -> New Co keeping its own blue: no block without Yo shift.
  assert.equal(DB.companyColorDecision('New Co', BLUE, base, 'Rose Lodge').block, false);
  assert.equal(DB.companyColorDecision('New Co', BLUE, yoShift, 'Rose Lodge').block, true);
});
test('Opal typed by hand is existing; no default pill/suggestion/placeholder', () => {
  assert.equal(DB.isExistingCompany('Opal', base), true);
  assert.equal(DB.companyColorDecision('Opal', '#ea580c', base).block, false);
  const r = read('js/roster.js');
  assert.match(r, /pillCompanies = uniqueCompanies\.filter\(item => window\.DB\.normalizeCompanyName\(item\.name\) !== 'opal'\)/);
  assert.match(r, /data-add="chips"\]'\), pillCompanies\.length/);
  assert.match(r, /#company-suggestions'\), pillCompanies\.map/);
  assert.doesNotMatch(r, /e\.g\. Rose Lodge, Opal/);
});
test('all conflict paths use decision; listShifts syncs Shift colours only; v234', () => {
  const r = read('js/roster.js'), db = read('js/db.js');
  assert.match(r, /companyColorDecision\?\.\(currentCompany, color\.hex, state\.shifts\)/);
  assert.match(r, /const blocked = Boolean\(currentCompany\.trim\(\) && !existingCompany/);
  assert.match(r, /if \(!decision\?\.block\) return null;/);
  assert.doesNotMatch(r, /companyColorConflict\?\.\(color\.hex, currentCompany/);
  assert.match(db, /if \(\(s\.entry_type \|\| 'Shift'\) !== 'Shift'\) return;\s+const k = \(s\.company/);
  assert.match(read('sw.js'), /couple-pwa-v242/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v242'/);
});
