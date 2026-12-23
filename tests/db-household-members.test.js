'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/db.js'), 'utf8');

function createDb() {
  const local = new Map();
  const window = { APP_CONFIG: {} };
  const sandbox = {
    window,
    localStorage: {
      getItem: key => local.has(key) ? local.get(key) : null,
      setItem: (key, value) => local.set(key, String(value)),
      removeItem: key => local.delete(key)
    },
    console
  };
  vm.runInNewContext(source, sandbox, { filename: 'js/db.js' });
  return { window, DB: window.DB };
}

test('loadHousehold uses the saved household display name as the current person', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1', email: 'member@example.com', user_metadata: { name: 'Auth Name' } };
  let selected = '';
  window.supabaseClient = {
    from(table) {
      assert.equal(table, 'household_members');
      return {
        select(columns) { selected = columns; return this; },
        eq() { return this; },
        limit() { return this; },
        maybeSingle: async () => ({ data: { household_id: 'household-1', display_name: 'Asha Rai' }, error: null })
      };
    }
  };
  assert.equal(await DB.loadHousehold(), 'household-1');
  assert.match(selected, /display_name/);
  assert.equal(DB.currentPersonName, 'Asha Rai');
});

test('loadHousehold falls back to auth name when the stored value is the generic Member default', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-2', email: 'member@example.com', user_metadata: { name: 'Riley' } };
  window.supabaseClient = {
    from() {
      return {
        select() { return this; },
        eq() { return this; },
        limit() { return this; },
        maybeSingle: async () => ({ data: { household_id: 'household-2', display_name: 'Member' }, error: null })
      };
    }
  };
  await DB.loadHousehold();
  assert.equal(DB.currentPersonName, 'Riley');
});

test('listHouseholdMembers returns members for the current household', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1' };
  DB.currentHouseholdId = 'household-1';
  const rows = [{ user_id: 'user-1', display_name: 'Asha' }, { user_id: 'user-2', display_name: 'Riley' }];
  let filtered = '';
  window.supabaseClient = {
    from(table) {
      assert.equal(table, 'household_members');
      return {
        select(columns) { assert.equal(columns, 'user_id,display_name'); return this; },
        eq(column, value) { filtered = value; assert.equal(column, 'household_id'); return this; },
        then(resolve, reject) { return Promise.resolve({ data: rows, error: null }).then(resolve, reject); }
      };
    }
  };
  assert.deepEqual(await DB.listHouseholdMembers(), rows);
  assert.equal(filtered, 'household-1');
  assert.deepEqual(await DB.listHouseholdChatMembers(), rows);
});

test('createAccount rejects blank and overlong display names before signup', async () => {
  const { window, DB } = createDb();
  let signUpCalled = false;
  window.supabaseClient = { auth: { signUp: async () => { signUpCalled = true; return { data: {}, error: null }; } } };
  await assert.rejects(DB.createAccount('member@example.com', 'long-enough-password', 'Home', '   '), /between 1 and 40 characters/);
  await assert.rejects(DB.createAccount('member@example.com', 'long-enough-password', 'Home', 'x'.repeat(41)), /between 1 and 40 characters/);
  assert.equal(signUpCalled, false);
});

test('saveExpense rejects payer names longer than 40 characters before writing', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1' };
  DB.requireHousehold = async () => 'household-1';
  window.supabaseClient = { from() { throw new Error('Unexpected database write'); } };
  await assert.rejects(DB.saveExpense({
    description: 'Groceries', amount: 12.5, paid_by: 'x'.repeat(41), spent_on: '2026-12-23'
  }), /up to 40 characters/);
});

test('saveReminder rejects target names longer than 40 characters before writing', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1' };
  DB.currentPersonName = 'Riley';
  DB.requireHousehold = async () => 'household-1';
  window.supabaseClient = { from() { throw new Error('Unexpected database write'); } };
  await assert.rejects(DB.saveReminder({
    title: 'Pay bill', remind_at: '2026-12-24T01:00:00.000Z', person: 'x'.repeat(41)
  }), /up to 40 characters/);
});

test('validateHouseholdPersonName returns canonical names and Everyone', async () => {
  const { DB } = createDb();
  DB.currentPersonName = 'Asha Rai';
  DB.listHouseholdMembers = async () => [
    { user_id: 'user-1', display_name: 'Asha Rai' },
    { user_id: 'user-2', display_name: 'Riley Chen' }
  ];

  assert.equal(await DB.validateHouseholdPersonName('rIlEy ChEn'), 'Riley Chen');
  assert.equal(await DB.validateHouseholdPersonName('BOTH', { allowBoth: true }), 'both');
});

test('validateHouseholdPersonName rejects a name outside the household', async () => {
  const { DB } = createDb();
  DB.currentPersonName = 'Asha Rai';
  DB.listHouseholdMembers = async () => [{ user_id: 'user-1', display_name: 'Asha Rai' }];

  await assert.rejects(
    DB.validateHouseholdPersonName('Someone Else'),
    /belonging to this household/
  );
});

test('saveExpense rejects a payer outside the household before writing', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1' };
  DB.requireHousehold = async () => 'household-1';
  DB.listHouseholdMembers = async () => [{ user_id: 'user-1', display_name: 'Asha Rai' }];
  window.supabaseClient = { from() { throw new Error('Unexpected database write'); } };

  await assert.rejects(
    DB.saveExpense({ description: 'Groceries', amount: 20, paid_by: 'Someone Else' }),
    /belonging to this household/
  );
});

test('saveReminder rejects a recipient outside the household before writing', async () => {
  const { window, DB } = createDb();
  DB.currentUser = { id: 'user-1' };
  DB.currentPersonName = 'Asha Rai';
  DB.requireHousehold = async () => 'household-1';
  DB.listHouseholdMembers = async () => [{ user_id: 'user-1', display_name: 'Asha Rai' }];
  window.supabaseClient = { from() { throw new Error('Unexpected database write'); } };

  await assert.rejects(
    DB.saveReminder({
      title: 'Pay bill',
      remind_at: '2026-12-24T01:00:00.000Z',
      person: 'Someone Else'
    }),
    /belonging to this household/
  );
});
