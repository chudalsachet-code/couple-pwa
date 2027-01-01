'use strict';
// DB-backed hardening batch: delete_my_account rate limit, owner-delete
// re-auth + locked last-owner RPC, atomic loan delete, paid_by_id.
// SQL/Edge behaviour that cannot run here is checked by source; the
// frontend fallbacks and settle maths are exercised directly.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const MIGRATIONS = [
  '20261226230000_delete_my_account_rate_limit',
  '20261226230100_owner_delete_user_reauth_locked',
  '20261226230200_delete_loan_atomic',
  '20261226230300_paid_by_id',
];

function createDb() {
  const local = new Map();
  const window = { APP_CONFIG: {} };
  const sandbox = {
    window,
    localStorage: {
      getItem: (key) => (local.has(key) ? local.get(key) : null),
      setItem: (key, value) => local.set(key, String(value)),
      removeItem: (key) => local.delete(key),
    },
    console,
  };
  vm.runInNewContext(read('js/settle.js'), sandbox, { filename: 'js/settle.js' });
  vm.runInNewContext(read('js/db.js'), sandbox, { filename: 'js/db.js' });
  const DB = window.DB;
  DB.currentUser = { id: 'user-a', email: 'a@example.com' };
  DB.currentHouseholdId = 'household-1';
  DB.currentPersonName = 'Asha';
  DB.members = [
    { user_id: 'user-a', display_name: 'Asha' },
    { user_id: 'user-b', display_name: 'Ben' },
  ];
  DB.rememberExpenseCategory = async () => false;
  DB.addHistorySafe = async () => {};
  return { window, DB };
}

// Chainable, awaitable Supabase query stub recording delete/insert calls.
function queryStub(result, calls, table) {
  const query = {
    delete() { calls.push([table, 'delete']); return query; },
    insert(values) { calls.push([table, 'insert', values]); return Promise.resolve(result); },
    update(values) { calls.push([table, 'update', values]); return query; },
    eq() { return query; },
    not() { return query; },
    is() { return query; },
    select() { return query; },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
  return query;
}

test('migrations are timestamped after existing ones and each has a rollback', () => {
  const existing = fs.readdirSync(path.join(__dirname, '../supabase/migrations'))
    .filter((name) => !MIGRATIONS.some((m) => name.startsWith(m)) && !name.startsWith('20261227090000_installment_plans') && !name.startsWith('20261227130000_own_behalf_split_paid_by') && !name.startsWith('20261227180000_member_income') && !name.startsWith('20261227190000_food_log') && !name.startsWith('20261228180000_life_features') && !name.startsWith('20261228190000_owner_delete_user_clears_records') && !name.startsWith('20270101100000_tighten_function_grants') && !name.startsWith('20270101110000_no_duplicate_bills')).sort();
  for (const name of MIGRATIONS) {
    assert.ok(name > existing[existing.length - 1], `${name} after ${existing[existing.length - 1]}`);
    assert.ok(fs.existsSync(path.join(__dirname, `../supabase/migrations/${name}.sql`)), name);
    assert.ok(fs.existsSync(path.join(__dirname, `../supabase/rollback/${name}.down.sql`)), `${name} rollback`);
  }
});

test('delete_my_account rate limit records failures and returns a status', () => {
  const sql = read(`supabase/migrations/${MIGRATIONS[0]}.sql`);
  assert.match(sql, /create table if not exists private\.delete_account_attempts/);
  assert.match(sql, /purpose in \('self_delete', 'owner_delete'\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table private\.delete_account_attempts/);
  assert.match(sql, /returns text/);
  assert.match(sql, /v_failures >= 5 then return 'rate_limited'/);
  assert.match(sql, /interval '15 minutes'/);
  assert.match(sql, /insert into private\.delete_account_attempts \(user_id, purpose\) values \(v_uid, 'self_delete'\)/);
  assert.match(sql, /return 'bad_password'/);
  assert.match(sql, /return 'deleted'/);
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\('couple_pwa_account_deletion'\)\)/);
  // The rest of the original deletion body is preserved.
  assert.match(sql, /The app owner account cannot be deleted while it is the only account/);
  assert.match(sql, /delete from auth\.users where id=v_uid/);
  const down = read(`supabase/rollback/${MIGRATIONS[0]}.down.sql`);
  assert.match(down, /returns void/);
  assert.match(down, /That password is not correct/);
  assert.doesNotMatch(down, /rate_limited/);
});

test('delete-account edge and frontend interpret the status, with old-RPC fallback', async () => {
  const edge = read('supabase/functions/delete-account/index.ts');
  assert.match(edge, /data === "bad_password"/);
  assert.match(edge, /data === "rate_limited"[\s\S]*429/);
  assert.match(edge, /data !== null && data !== "deleted"/);

  for (const [status, message] of [
    ['bad_password', /That password is not correct/],
    ['rate_limited', /Too many password attempts/],
  ]) {
    const { window, DB } = createDb();
    window.supabaseClient = {
      functions: { invoke: async () => ({ error: { context: { status: 404 } } }) },
      rpc: async () => ({ data: status, error: null }),
    };
    await assert.rejects(DB.deleteAccount('secret', 'DELETE'), message);
  }
  // Pre-migration void RPC: null data, no error = deleted.
  const { window, DB } = createDb();
  let signedOut = false;
  DB.signOut = async () => { signedOut = true; };
  window.supabaseClient = {
    functions: { invoke: async () => ({ error: { context: { status: 404 } } }) },
    rpc: async () => ({ data: null, error: null }),
  };
  await DB.deleteAccount('secret', 'DELETE');
  assert.equal(signedOut, true);
});

test('owner_delete_user RPC re-auths, locks, then checks last-owner safeguards', () => {
  const sql = read(`supabase/migrations/${MIGRATIONS[1]}.sql`);
  assert.match(sql, /create or replace function public\.owner_delete_user\(/);
  assert.match(sql, /security definer/);
  // Owner check before password check (no password oracle for non-owners),
  // password before the advisory lock, lock before last-owner checks.
  const ownerAt = sql.indexOf("return 'not_owner'");
  const passwordAt = sql.indexOf("return 'bad_password'");
  const lockAt = sql.indexOf('pg_advisory_xact_lock');
  const lastOwnerAt = sql.indexOf("return 'last_app_owner'");
  assert.ok(ownerAt > -1 && ownerAt < passwordAt && passwordAt < lockAt && lockAt < lastOwnerAt);
  assert.match(sql, /purpose = 'owner_delete'/);
  assert.match(sql, /v_failures >= 5 then return 'rate_limited'/);
  assert.match(sql, /from public\.account_approvers order by user_id for update/);
  assert.match(sql, /order by h\.id for update/);
  assert.match(sql, /return 'sole_household_owner'/);
  assert.match(sql, /return 'email_mismatch'/);
  assert.match(sql, /insert into public\.app_activity_log/);
  assert.match(sql, /delete from auth\.users where id = p_target/);
  assert.match(sql, /revoke all on function public\.owner_delete_user\(uuid, text, text\) from public, anon/);
  assert.match(sql, /grant execute on function public\.owner_delete_user\(uuid, text, text\) to authenticated/);
  const down = read(`supabase/rollback/${MIGRATIONS[1]}.down.sql`);
  assert.match(down, /drop function if exists public\.owner_delete_user\(uuid, text, text\)/);
});

test('owner-delete-user edge uses the RPC and only falls back when it is missing', () => {
  const edge = read('supabase/functions/owner-delete-user/index.ts');
  assert.match(edge, /caller\.rpc\("owner_delete_user"/);
  assert.match(edge, /p_password: password/);
  assert.match(edge, /Enter your password to confirm/);
  assert.match(edge, /PGRST202/);
  assert.match(edge, /if \(!rpcMissing\)/);
  // Fallback still re-authenticates, and only ends the throwaway session.
  assert.match(edge, /signInWithPassword/);
  assert.match(edge, /signOut\(\{ scope: "local" \}\)/);
  assert.match(edge, /admin\.auth\.admin\.deleteUser/);
  const admin = read('js/admin.js');
  assert.match(admin, /askPassword/);
  assert.match(admin, /type="password"/);
  assert.match(admin, /body: \{ user_id: deleteUser, confirm_email: typed, password \}/);
});

test('delete_loan_atomic mirrors creator RLS and deletes both tables together', () => {
  const sql = read(`supabase/migrations/${MIGRATIONS[2]}.sql`);
  assert.match(sql, /create or replace function public\.delete_loan_atomic\(/);
  assert.match(sql, /l\.created_by = v_uid/);
  assert.match(sql, /public\.is_household_member\(p_household_id\)/);
  assert.match(sql, /for update/);
  assert.ok(sql.indexOf('delete from public.household_loan_repayments')
    < sql.indexOf('delete from public.household_loans'));
  assert.match(sql, /grant execute on function public\.delete_loan_atomic\(uuid, uuid\) to authenticated/);
  assert.match(read(`supabase/rollback/${MIGRATIONS[2]}.down.sql`),
    /drop function if exists public\.delete_loan_atomic\(uuid, uuid\)/);
});

test('db.deleteLoan prefers the RPC, falls back only when it is missing', async () => {
  // RPC success: no table deletes at all.
  {
    const { window, DB } = createDb();
    const calls = [];
    window.supabaseClient = {
      rpc: async (name, args) => {
        assert.equal(name, 'delete_loan_atomic');
        assert.deepEqual({ ...args }, { p_loan_id: 'loan-1', p_household_id: 'household-1' });
        return { data: true, error: null };
      },
      from: (table) => queryStub({ data: [{ id: 'loan-1' }], error: null }, calls, table),
    };
    assert.deepEqual({ ...(await DB.deleteLoan({ id: 'loan-1' })) }, { id: 'loan-1', deleted: true });
    assert.deepEqual(calls, []);
  }
  // RPC false: not the creator.
  {
    const { window, DB } = createDb();
    window.supabaseClient = { rpc: async () => ({ data: false, error: null }), from: () => { throw new Error('no fallback'); } };
    await assert.rejects(DB.deleteLoan('loan-1'), /Only the person who recorded this loan/);
  }
  // RPC missing (migration not applied): old two-step path.
  {
    const { window, DB } = createDb();
    const calls = [];
    window.supabaseClient = {
      rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }),
      from: (table) => queryStub({ data: [{ id: 'loan-1' }], error: null }, calls, table),
    };
    await DB.deleteLoan('loan-1');
    assert.deepEqual(calls.map(([table, op]) => `${table}:${op}`),
      ['household_loan_repayments:delete', 'household_loans:delete']);
  }
  // Any other RPC error fails closed without the fallback.
  {
    const { window, DB } = createDb();
    window.supabaseClient = {
      rpc: async () => ({ data: null, error: { code: '42501', message: 'Please sign in again.' } }),
      from: () => { throw new Error('no fallback'); },
    };
    await assert.rejects(DB.deleteLoan('loan-1'), /Could not delete that loan/);
  }
});

test('paid_by_id migration is additive with a unique-name backfill', () => {
  const sql = read(`supabase/migrations/${MIGRATIONS[3]}.sql`);
  assert.match(sql, /alter table public\.household_expenses\s+add column if not exists paid_by_id uuid\s+references auth\.users\(id\) on delete set null/);
  assert.match(sql, /alter table public\.recurring_expenses\s+add column if not exists paid_by_id uuid/);
  assert.match(sql, /create index if not exists household_expenses_household_paid_by_id_idx/);
  // Backfill only where exactly one member matches the stored name.
  assert.equal((sql.match(/\) = 1;/g) || []).length, 2);
  assert.match(sql, /e\.paid_by_id is null/);
  assert.doesNotMatch(sql, /drop\s+(table|column)|truncate/i);
  const down = read(`supabase/rollback/${MIGRATIONS[3]}.down.sql`);
  assert.match(down, /drop column if exists paid_by_id/);
});

test('settle balances prefer paid_by_id and fall back to the payer name', () => {
  const window = {};
  vm.runInContext(read('js/settle.js'), vm.createContext({ window }));
  const members = [
    { user_id: 'user-a', display_name: 'Asha' },
    { user_id: 'user-b', display_name: 'Ben' },
  ];
  // Renamed payer: the stored name no longer matches anyone, the id does.
  let total = window.Settle.balances(
    [{ amount: 20, paid_by: 'Old Name', paid_by_id: 'user-a', split_between: ['user-a', 'user-b'] }], members);
  assert.equal(total.get('user-b'), -1000);
  assert.equal(total.get('user-a'), 1000);
  // Shared name: name alone would pick the wrong member, id wins.
  total = window.Settle.balances(
    [{ amount: 20, paid_by: 'Asha', paid_by_id: 'user-b', split_between: ['user-a', 'user-b'] }], members);
  assert.equal(total.get('user-a'), -1000);
  // No id (older row) or unknown id: name fallback still works.
  for (const row of [
    { amount: 20, paid_by: 'Ben', split_between: ['user-a', 'user-b'] },
    { amount: 20, paid_by: 'Ben', paid_by_id: 'former-member', split_between: ['user-a', 'user-b'] },
  ]) {
    total = window.Settle.balances([row], members);
    assert.equal(total.get('user-a'), -1000);
    assert.equal(total.get('user-b'), 1000);
  }
});

test('resolvePayerId only resolves unambiguous members', async () => {
  const { DB } = createDb();
  assert.equal(await DB.resolvePayerId('asha'), 'user-a');
  assert.equal(await DB.resolvePayerId('Nobody'), null);
  assert.equal(await DB.resolvePayerId('Asha', 'user-b'), 'user-b');
  DB.members.push({ user_id: 'user-c', display_name: 'Asha' });
  assert.equal(await DB.resolvePayerId('Asha'), null);
});

test('saveExpense writes paid_by_id and retries without it pre-migration', async () => {
  const { window, DB } = createDb();
  const inserts = [];
  window.supabaseClient = {
    from: () => ({
      insert: async (values) => {
        inserts.push(values);
        return inserts.length === 1
          ? { error: { code: 'PGRST204', message: "Could not find the 'paid_by_id' column" } }
          : { error: null };
      },
    }),
  };
  // Paid by is forced to the signed-in user (Asha), never the claimed payer.
  const saved = await DB.saveExpense({
    description: 'Groceries', amount: 12.5, paid_by: 'Ben', paid_by_id: 'user-b',
    split_between: ['user-a'], spent_on: '2026-12-26', category: 'Food',
  });
  assert.equal(saved.paid_by_id, 'user-a');
  assert.equal(saved.paid_by, 'Asha');
  assert.equal(inserts.length, 2);
  assert.equal(inserts[0].paid_by_id, 'user-a');
  assert.equal('paid_by_id' in inserts[1], false);
  assert.equal(inserts[1].paid_by, 'Asha');
});

test('recordSettlement records the payer id', async () => {
  const { window, DB } = createDb();
  window.Region = { money: (value) => `$${value}` };
  DB.listExpenses = async () => [];
  const calls = [];
  window.supabaseClient = {
    from: (table) => queryStub({ data: [], error: null }, calls, table),
  };
  await DB.recordSettlement({ from: 'user-a', to: 'user-b', cents: 500 });
  const insert = calls.find(([table, op]) => table === 'household_expenses' && op === 'insert');
  assert.equal(insert[2].paid_by, 'Asha');
  assert.equal(insert[2].paid_by_id, 'user-a');
});

test('frontend writes paid_by_id on every expense/bill path', () => {
  const db = read('js/db.js');
  // saveExpense, addRecurring, markRecurringPaid, updateRecurring,
  // recordSettlement, plus the queued-write strip-retry helper.
  assert.ok((db.match(/paid_by_id/g) || []).length >= 10);
  assert.match(db, /writeWithPayerId/);
  assert.match(db, /'PGRST204', '42703', '23503'/);
  const expenses = read('js/expenses.js');
  assert.match(expenses, /payerName/);
  assert.match(expenses, /r\.paid_by_id/);
});
