const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load(extra = {}) {
  const window = { ...extra };
  vm.runInNewContext(fs.readFileSync('js/data-import.js', 'utf8'), { window });
  return window.DataImport;
}
const id = n => `00000000-0000-4000-8000-00000000000${n}`;
const bundle = extra => JSON.stringify({ format: 'the-roster-export', version: 1, ...extra });

test('rejects other files and unknown versions', () => {
  const { plan } = load();
  assert.throws(() => plan('nope', []), /valid JSON/);
  assert.throws(() => plan('{}', []), /not an export/);
  assert.throws(() => plan(JSON.stringify({ format: 'the-roster-export', version: 2 }), []), /version/);
  assert.throws(() => plan(bundle({ shopping: [{ id: 'x' }] }), ['shopping']), /damaged/);
});

test('takes only ticked categories and allowed columns', () => {
  const result = load().plan(bundle({ shopping: [{ id: id(1), name: 'Milk', household_id: 'other', created_by: 'x' }], reminders: [{ id: id(2) }] }), ['shopping']);
  assert.equal(result.total, 1);
  assert.deepEqual(Object.keys(result.sections[0].rows[0]), ['id', 'name']);
});

test('adds only missing records under the current household and skips what must not be recreated', async () => {
  const inserted = [];
  const client = { from: table => {
    let wanted;
    const q = { select: () => q, eq: (col, value) => { if (col === 'id') wanted = value; return q; },
      maybeSingle: async () => ({ data: wanted === id(1) ? { id: wanted } : null }),
      insert: async record => { inserted.push({ table, record }); return {}; } };
    return q;
  } };
  const DB = { currentUser: { id: 'me' }, currentPersonName: 'Alex', members: [{ user_id: id(9) }],
    requireHousehold: async () => 'h1', loadMembers: async () => {}, addHistorySafe: async () => {},
    addShift: async () => { throw new Error('should not be called'); } };
  const api = load({ DB, supabaseClient: client });
  const result = await api.run(api.plan(bundle({
    shifts: [{ id: id(3), person: 'Sam', shift_date: '2027-01-01' }],
    expenses: [{ id: id(1), description: 'Old', amount: 10, spent_on: '2026-01-01' }, { id: id(2), description: 'New', amount: 20, spent_on: '2026-01-02', split_between: [id(9), id(8)] }],
    reminders: [{ id: id(4), title: 'Past', status: 'pending', remind_at: '2020-01-01T00:00:00Z' }]
  }), ['shifts', 'expenses', 'reminders']));
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.skipped.length, 2);
  assert.equal(inserted[0].record.household_id, 'h1');
  assert.equal(inserted[0].record.created_by, 'me');
  assert.deepEqual([...inserted[0].record.split_between], [id(9)]);
  assert.equal(inserted[0].record.is_settlement, false);
});
