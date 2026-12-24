'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/db.js'), 'utf8');

function createDb(client) {
  const window = { APP_CONFIG: {}, supabaseClient: client };
  vm.runInNewContext(source, { window, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, console });
  return window.DB;
}

test('export includes every section and leaves out account ids', async () => {
  const rows = { shifts: [{ id: 's', company: 'Cafe', household_id: 'h', owner_id: 'u' }], household_expenses: [{ id: 'e', created_by: 'u' }], shopping_items: [{ id: 'i' }], reminders: [{ id: 'r' }], household_members: [{ user_id: 'u', display_name: 'Asha', role: 'admin', color_index: 0 }] };
  const DB = createDb({ from: table => { const b = { select: () => b, eq: () => b, order: () => b, range: async () => ({ data: rows[table], error: null }), then: (ok, no) => Promise.resolve({ data: rows[table], error: null }).then(ok, no) }; return b; } });
  DB.currentUser = { id: 'u' };
  DB.currentHouseholdId = 'h';
  const data = await DB.exportHousehold();
  for (const key of ['members', 'labels', 'shifts', 'expenses', 'shopping', 'reminders']) assert.equal(data[key].length, 1, key);
  assert.doesNotMatch(JSON.stringify(data), /owner_id|created_by|household_id|user_id/);
});

test('deleting an account needs the typed confirmation', async () => {
  const DB = createDb({});
  await assert.rejects(DB.deleteAccount('password', 'delete'), /Type DELETE/);
});

test('a wrong password from the delete function is reported and nothing else runs', async () => {
  let fallback = false;
  const DB = createDb({
    functions: { invoke: async () => ({ error: { context: { status: 400, json: async () => ({ error: 'That password is not correct' }) } } }) },
    rpc: async () => { fallback = true; return {}; }
  });
  await assert.rejects(DB.deleteAccount('bad', 'DELETE'), /password is not correct/);
  assert.equal(fallback, false);
});
