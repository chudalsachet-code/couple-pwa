const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(f, 'utf8');

test('expense form: paid by locked to you, split optional with others only', () => {
  const ui = read('js/expenses.js');
  assert.match(ui, /expense-payer-locked/);
  assert.doesNotMatch(ui, /<select id="expense-payer">/);
  assert.match(ui, /Split with \(optional\)/);
  // Options are other household members only — never yourself.
  assert.match(ui, /otherMembers = members\.filter\(m => String\(m\.user_id\) !== String\(window\.DB\.currentUser/);
  assert.match(ui, /otherMembers\.map\(m=>`<label><input type="checkbox" name="split"/);
  // No split checkbox is pre-checked, and none ticked is valid (just payer):
  // no mandatory-choice shake/error anywhere in the form.
  assert.doesNotMatch(ui, /checkbox name=.split.[^>]* checked/);
  assert.doesNotMatch(ui, /Choose who to split with/);
  assert.match(ui, /Just you pay/);
  assert.match(ui, /Each pays .*split \$\{n\} ways/);
  // Opening a new form resets split to none and payer to the signed-in user.
  assert.match(ui, /resetPayerSplit/);
  assert.match(ui, /box\.checked = false/);
  // Split options come from current household members only.
  assert.match(ui, /listHouseholdMembers/);
  assert.match(ui, /m\.household_id === window\.DB\.currentHouseholdId/);
  // Partner items are view-only; settle Pay only when you are the payer.
  assert.match(ui, /View only/);
  assert.match(ui, /String\(t\.from\) === String\(window\.DB\.currentUser\?\.id\)/);
});

test('dropdowns in logical order: frequency Daily to Yearly, categories alphabetical', () => {
  const ui = read('js/expenses.js');
  const howOften = ui.match(/const HOW_OFTEN = \[(.*?)\];/)[1];
  const order = [...howOften.matchAll(/\['(\w+)'/g)].map(m => m[1]);
  assert.deepEqual(order, ['daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly']);
  // Monthly stays the selected default.
  assert.match(ui, /value==='monthly'\?'selected':''/);
  for (const name of ['BILL_CATEGORIES', 'EVERYDAY_CATEGORIES']) {
    const list = ui.match(new RegExp(`const ${name} = \\[(.*?)\\];`))[1];
    const cats = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.deepEqual(cats, [...cats].sort((a, b) => a.localeCompare(b)), name);
  }
  // Pay cycle frequency already Daily..Monthly; shift repeat ascending.
  const pay = read('js/pay.js');
  const payOrder = [...pay.matchAll(/<option value="(daily|weekly|fortnightly|monthly)"/g)].map(m => m[1]);
  assert.deepEqual(payOrder, ['daily', 'weekly', 'fortnightly', 'monthly']);
  const roster = read('js/roster.js');
  assert.match(roster, /id="shift-repeat"><option value="1">Does not repeat<\/option><option value="2">/);
  // Household overview: people alphabetical, types in logical order.
  const home = read('js/home.js');
  assert.match(home, /people = .*\.sort\(\)/);
  assert.match(home, /typeOrder = \['Shift', 'Event', 'Appointment'/);
});

function createDb() {
  const window = { APP_CONFIG: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  window.window = window;
  vm.runInContext(read('js/db.js'), vm.createContext({ window, console, navigator: {}, crypto: globalThis.crypto, setTimeout, clearTimeout }));
  const DB = window.DB;
  DB.currentUser = { id: 'user-a' };
  DB.currentPersonName = 'Asha';
  DB.currentHouseholdId = 'h1';
  DB.members = [
    { user_id: 'user-a', display_name: 'Asha' },
    { user_id: 'user-b', display_name: 'Ben' },
  ];
  DB.requireHousehold = async () => 'h1';
  DB.listHouseholdMembers = async () => DB.members;
  DB.rememberExpenseCategory = async () => {};
  DB.addHistorySafe = async () => {};
  return { window, DB };
}

test('db: split optional (empty = just payer), household-only, payer forced', async () => {
  const { window, DB } = createDb();
  const inserts = [];
  window.supabaseClient = { from: () => ({ insert: async v => { inserts.push(v); return { error: null }; } }) };
  // Nobody ticked: saves as just the payer, no error.
  const solo = await DB.saveExpense({ description: 'Solo', amount: 10, paid_by: 'Ben', split_between: [] });
  assert.deepEqual([...solo.split_between], ['user-a']);
  const omitted = await DB.saveExpense({ description: 'Omitted', amount: 10 });
  assert.deepEqual([...omitted.split_between], ['user-a']);
  await assert.rejects(
    DB.saveExpense({ description: 'X', amount: 10, split_between: ['outsider'] }),
    /people in this household/);
  // Ticking another member shares payer + them; payer claim is forced.
  const saved = await DB.saveExpense({
    description: 'X', amount: 10, paid_by: 'Ben', paid_by_id: 'user-b', split_between: ['user-b'],
  });
  assert.equal(saved.paid_by, 'Asha');
  assert.equal(saved.paid_by_id, 'user-a');
  assert.deepEqual([...saved.split_between], ['user-a', 'user-b']);
  assert.equal(inserts.length, 3);
});

test('db: editing a partner expense is refused, own edit keeps payer and split', async () => {
  const { window, DB } = createDb();
  const partnerRow = { id: 'e1', household_id: 'h1', created_by: 'user-b', paid_by: 'Ben', paid_by_id: 'user-b', split_between: ['user-a', 'user-b'] };
  window.supabaseClient = {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: partnerRow, error: null }) }) }) }),
      update: () => { throw new Error('must not write'); },
    }),
  };
  await assert.rejects(
    DB.saveExpense({ id: 'e1', description: 'X', amount: 10, split_between: ['user-a'] }),
    /only edit your own/);

  const ownRow = { ...partnerRow, created_by: 'user-a', paid_by: 'Asha', paid_by_id: 'user-a' };
  const updates = [];
  window.supabaseClient = {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: ownRow, error: null }) }) }) }),
      update: v => { updates.push(v); return { eq: () => ({ eq: async () => ({ error: null }) }) }; },
    }),
  };
  const saved = await DB.saveExpense({ id: 'e1', description: 'Y', amount: 12, paid_by: 'Ben', paid_by_id: 'user-b' });
  assert.equal(saved.paid_by, 'Asha');
  assert.deepEqual([...saved.split_between], ['user-a', 'user-b']);
});

test('db: reminders forced to self, settlement only by the payer', async () => {
  const { window, DB } = createDb();
  const inserts = [];
  window.supabaseClient = {
    from: () => ({
      insert: v => { inserts.push(v); return { select: () => ({ single: async () => ({ data: v, error: null }) }) }; },
    }),
  };
  const saved = await DB.saveReminder({ title: 'T', remind_at: '2027-01-01T01:00:00.000Z', person: 'Ben' });
  assert.equal(saved.person, 'Asha');
  assert.equal(inserts[0].created_by, 'user-a');
  await assert.rejects(DB.recordSettlement({ from: 'user-b', to: 'user-a', cents: 100 }),
    /Only the person who paid/);
});

test('migration enforces own-behalf rules server-side, guide exists', () => {
  const sql = read('supabase/migrations/20261227130000_own_behalf_split_paid_by.sql');
  assert.match(sql, /new\.paid_by_id := v_uid/);
  // Empty split becomes payer-only in the database too; never mandatory.
  assert.doesNotMatch(sql, /Choose who to split with/);
  assert.match(sql, /new\.split_between := array\[coalesce\(new\.paid_by_id, new\.created_by, v_uid\)\]/);
  assert.match(sql, /Split choices must be people in this household/);
  assert.match(sql, /only edit your own/);
  assert.ok(fs.existsSync('supabase/rollback/20261227130000_own_behalf_split_paid_by.down.sql'));
  assert.match(read('docs/APPLY_SPLIT_PAID_BY.md'), /SQL Editor/);
  assert.match(read('sw.js'), /couple-pwa-v132/);
});
