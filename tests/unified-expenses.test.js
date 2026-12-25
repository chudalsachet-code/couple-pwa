const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load(path, globals = {}) {
  const context = vm.createContext(globals);
  vm.runInContext(fs.readFileSync(path, 'utf8'), context);
  return context;
}

test('recurring next dates support daily, weekly, fortnightly and monthly cadences', () => {
  const window = {};
  load('js/settle.js', { window });
  const next = window.Settle.nextRecurring;
  assert.equal(next('2026-12-25', 'daily'), '2026-12-26');
  assert.equal(next('2026-10-04', 'daily'), '2026-10-05'); // date-only arithmetic across Melbourne DST
  assert.equal(next('2026-12-25', 'weekly'), '2027-01-01');
  assert.equal(next('2026-12-25', 'fortnightly'), '2027-01-08');
  assert.equal(next('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(next('2027-02-28', 'monthly', 31), '2027-03-31');
});

test('category symbols are stable and map common categories to distinct symbols', () => {
  const window = {};
  load('js/settle.js', { window });
  const symbol = window.Settle.categorySymbol;
  assert.equal(symbol('Rent'), '⌂');
  assert.equal(symbol('Electricity'), 'ϟ');
  assert.equal(symbol('SIM/Mobile'), '▣');
  assert.equal(symbol('Wi-Fi/Internet'), '◉');
  assert.equal(symbol('Groceries'), '▤');
  assert.equal(symbol('Shopping'), '◇');
  assert.equal(symbol('My custom category'), symbol('My custom category'));
  assert.ok(symbol('My custom category'));
});

test('expense category memory is household-scoped and protected by RLS', () => {
  const migration = fs.readFileSync('supabase/migrations/20261225160000_expense_categories_and_daily_cadence.sql', 'utf8');
  assert.match(migration, /create table if not exists publicassert.match(fs.readFileSync('js/home.js', 'utf8'), /const shiftIsFuture = s =>[\\s\\S]*?timing\\.from > now/);.household_expense_categories/);
  assert.match(migration, /unique \(household_id, category_key\)/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /is_household_member\(household_id\)/);
  assert.match(migration, /created_by = \(select auth\.uid\(\)\)/);
  assert.match(migration, /revoke all .* from anon, public/i);
  assert.match(migration, /grant select, insert, update .* to authenticated/i);
});

test('the unified expense form uses a text category autocomplete and has no category icons', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(ui, /id="expense-category" list="expense-category-suggestions"/);
  assert.match(ui, /datalist id="expense-category-suggestions"/);
  assert.match(ui, /One-time \/ Variable/);
  assert.match(ui, /Recurring \/ Fixed Bill/);
  assert.match(ui, /id="expense-recurring-options"/);
  assert.doesNotMatch(ui, /id="expense-repeat"/);
  assert.match(ui, /id="expense-cadence"/);
  assert.match(ui, /anchor_date:entry\.spent_on/);
  assert.doesNotMatch(ui.slice(ui.indexOf('<form id="expense-form"'), ui.indexOf('</form>')), /🛒|🏠|⚡|📱|🌐|categorySymbol/);
  assert.match(ui, /window\.Settle\.categorySymbol\(r\.category\)/);
});

test('one-time expenses and recurring bills use separate save paths', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(ui, /if \(!editingId && expenseType==='fixed'\)\s*\{\s*result=await window\.DB\.addRecurring/);
  assert.match(ui, /else result=await window\.DB\.saveExpense\(entry\)/);
  assert.match(ui, /value="\$\{localDate\(\)\}" required/);
  assert.match(ui, /id="loans-given-content" class="loans-content" hidden/);
  assert.match(ui, /Show Loans Given/);
  assert.match(ui, /aria-expanded="false" aria-controls="loans-given-content"/);
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /async rememberExpenseCategory/);
  assert.match(db, /async listExpenseCategories/);
  assert.match(db, /kind: 'expenses', op: update \? 'update' : 'add'/);
  assert.match(db, /kind: 'categories', op: 'remember'/);
});

test('offline overlays preserve expense creates, edits and memorized categories', async () => {
  const store = (() => {
    const map = new Map();
    return { all: async () => [...map.values()], put: async e => map.set(e.key, e), remove: async k => map.delete(k) };
  })();
  const window = {};
  load('js/offline-queue.js', { window });
  const queue = window.OfflineQueue.create(store);
  await queue.add({ owner:'user|house', kind:'expenses', op:'add', id:'e1', data:{id:'e1',description:'Groceries',amount:25} });
  await queue.add({ owner:'user|house', kind:'expenses', op:'update', id:'e1', data:{id:'e1',description:'Weekly groceries',amount:30} });
  const expenses = await queue.overlay('user|house','expenses',[]);
  assert.equal(expenses[0].description,'Weekly groceries');
  assert.equal(expenses[0].amount,30);
  await queue.add({ owner:'user|house', kind:'categories', op:'remember', id:'groceries', data:{category:'Groceries',category_key:'groceries'} });
  const categories = await queue.overlay('user|house','categories',[]);
  assert.equal(categories[0].category,'Groceries');
  assert.equal(categories[0].pending,true);
});

test('queued recurring payments appear in recent expenses as pending fixed bills', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /pendingPaymentKeys = new Set/);
  assert.match(db, /pending: true, expense_type: 'fixed'/);
  assert.match(db, /pendingPaymentKeys\.has\(row\.idempotency_key\)/);
});

test('recurring offline payment remains unique per bill and due date', () => {
  const migration = fs.readFileSync('supabase/migrations/20261225060000_expense_settle_up_recurring.sql', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(migration, /household_expenses_recurring_once[\s\S]*?\(recurring_id, spent_on\)/i);
  assert.match(db, /\.eq\('next_due', old_due\)/);
  assert.match(db, /insertError\.code !== '23505'/);
});


test('expense and weather scripts parse cleanly and CSS blocks are balanced', () => {
  for (const file of ['js/expenses.js', 'js/weather.js']) {
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(file, 'utf8')), file);
  }
  for (const file of ['pay.css', 'home.css', 'ui-refresh.css']) {
    const css = fs.readFileSync(file, 'utf8');
    assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, file + ' has balanced rule blocks');
  }
});


test('editing a variable expense allows conversion to a fixed recurring bill', () => {
  const source = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(source, /editingOriginalType==='variable' && expenseType==='fixed'/);
  assert.match(source, /window\.DB\.convertExpenseToRecurring\(entry,\$\('#expense-cadence',root\)\?\.value \|\| 'monthly',form\.dataset\.conversionId\)/);
  assert.match(source, /radio\.disabled=Boolean\(r\.recurring_id\)/);
  assert.match(source, /editingOriginalType=isFixedExpense\(r\)\?'fixed':'variable'/);
});


test('rent conversion compensates a failed expense update and can be retried with the same correlation ID', async () => {
  const window = {};
  load('js/db.js', { window });
  const db = window.DB;
  const recurring = new Map();
  let failUpdate = true;
  db.requireHousehold = async () => 'house-1';
  db.addRecurring = async item => {
    if (!recurring.has(item.id)) recurring.set(item.id, { id: item.id, description: item.description });
    return recurring.get(item.id);
  };
  db.saveExpense = async item => {
    if (failUpdate) { failUpdate = false; throw new Error('simulated step-two failure'); }
    return { ...item, pending: false };
  };
  db.deleteRecurring = async id => { recurring.delete(id); return { queued: false }; };

  await assert.rejects(
    db.convertExpenseToRecurring({ id: 'expense-1', description: 'Rent', spent_on: '2026-12-25' }, 'monthly', 'conversion-1'),
    /simulated step-two failure/
  );
  assert.equal(recurring.has('conversion-1'), false, 'the first step must be compensated');

  const recovered = await db.convertExpenseToRecurring(
    { id: 'expense-1', description: 'Rent', spent_on: '2026-12-25' }, 'monthly', 'conversion-1'
  );
  assert.equal(recovered.conversion_id, 'conversion-1');
  assert.equal(recovered.expense.expense_type, 'fixed');
  assert.equal(recurring.size, 1, 'retry must reuse the same recurring record ID');
});

test('offline rent-conversion queue entries retain correlation and compensate after a failed second step', async () => {
  const store = (() => {
    const map = new Map();
    return { all: async () => [...map.values()], put: async e => map.set(e.key, e), remove: async k => map.delete(k) };
  })();
  const window = {};
  load('js/offline-queue.js', { window });
  const queue = window.OfflineQueue.create(store);
  const owner = 'user-1|house-1';
  await queue.add({ owner, kind: 'recurring', op: 'add', id: 'conversion-2', correlationId: 'conversion-2', data: { id: 'conversion-2' } });
  await queue.add({ owner, kind: 'expenses', op: 'update', id: 'expense-2', correlationId: 'conversion-2', data: { id: 'expense-2' } });
  const entries = await queue.list(owner);
  assert.deepEqual(entries.map(entry => entry.correlationId), ['conversion-2', 'conversion-2']);

  const sent = [];
  const result = await queue.flush(owner, async entry => {
    sent.push(entry.kind + ':' + entry.op);
    if (entry.kind === 'expenses') {
      await queue.add({ owner, kind: 'recurring', op: 'delete', id: 'conversion-2', correlationId: 'conversion-2' });
      throw new Error('simulated permanent update failure');
    }
  });
  assert.deepEqual(sent, ['recurring:add', 'expenses:update', 'recurring:delete']);
  assert.equal(result.failed.length, 1);
  assert.equal((await queue.list(owner)).length, 0);
});

test('recurring rollback is supported by queued send and optimistic overlay', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const queue = fs.readFileSync('js/offline-queue.js', 'utf8');
  assert.match(db, /else if \(op === 'delete'\)[\s\S]*?rows\.delete\(\)/);
  assert.match(db, /correlationId\) await this\.rollbackExpenseConversion/);
  assert.match(queue, /kind === 'recurring' && e\.op === 'delete'[\s\S]*?result = result\.filter/);
});


test('Home week dates roll forward from today for exactly seven local calendar days', () => {
  const window = {};
  load('js/home.js', { window, localStorage: { getItem: () => null } });
  assert.deepEqual(Array.from(window.HomeView.weekDates('2026-12-25')), [
    '2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31'
  ]);
  assert.match(fs.readFileSync('js/home.js', 'utf8'), /date > today \|\| \(span\(s\)\?\.from && span\(s\)\.from > now\)/);
});

test('Home Mark Paid asks for explicit confirmation before recording payment', () => {
  const home = fs.readFileSync('js/home.js', 'utf8');
  assert.match(home, /window\.UI\.confirm\(\`Mark \$\{item\.description\}[\s\S]*?\,'Mark paid'\)/);
  assert.ok(home.indexOf('window.UI.confirm') < home.indexOf('window.DB.markRecurringPaid(item)'));
});
