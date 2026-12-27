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
  const migration = fs.readFileSync('supabase/migrations/20261225091610_expense_categories_and_daily_cadence.sql', 'utf8');
  assert.match(migration, /create table if not exists public\.household_expense_categories/);
  assert.match(migration, /unique \(household_id, category_key\)/i);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /is_household_member\(household_id\)/);
  assert.match(migration, /created_by = \(select auth\.uid\(\)\)/);
  assert.match(migration, /revoke all .* from anon, public/i);
  assert.match(migration, /grant select, insert, update .* to authenticated/i);
});

test('the add form first asks regular bill vs everyday spending, in friendly words', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(ui, /id="expense-category" list="expense-category-suggestions"/);
  assert.match(ui, /datalist id="expense-category-suggestions"/);
  assert.match(ui, /class="type-picker/);
  assert.match(ui, /<strong>Regular<\/strong>/);
  assert.match(ui, /<strong>One-off<\/strong>/);
  assert.match(ui, /<strong>Fixed<\/strong>/);
  assert.match(ui, /<strong>Varies<\/strong>/);
  assert.match(ui, /<span>Repeats<\/span><select id="expense-cadence">/);
  for (const cycle of ['weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly']) assert.match(ui, new RegExp(`\\['${cycle}'`));
  assert.match(ui, /Due date/);
  for (const category of ['Rent', 'Electricity', 'SIM / mobile', 'Internet', 'Water', 'Afterpay', 'Groceries', 'Eating out', 'Transport']) {
    assert.ok(ui.includes(`'${category}'`), category);
  }
  assert.doesNotMatch(ui, />Cadence<|Recurring expense|>Settle<|Settle up/i);
  assert.match(ui, /mini-owes/);
  assert.match(ui, /data-settle/);
  assert.match(ui, /<legend>Split with \(optional\)<\/legend>/);
  assert.match(ui, /anchor_date:entry\.spent_on/);
  assert.doesNotMatch(ui.slice(ui.indexOf('<form id="expense-form"'), ui.indexOf('</form>')), /🛒|🏠|⚡|📱|🌐|categorySymbol/);
  assert.match(ui, /window\.UI\.expenseSymbol\(bill\.description, bill\.category\)/);
});

test('dashboard shows this month, bills due/paid/still to pay, everyday and upcoming', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  for (const label of ['This month', 'Bills due', 'Everyday', 'mini-hero', 'mini-stats', 'dash-chip', 'bill-group', 'bill-card', 'mini-row', 'mini-actions', 'bill-badge', 'is-due', 'is-paid', 'is-overdue', 'type-option']) {
    assert.ok(ui.includes(label), label);
  }
  assert.match(fs.readFileSync('js/settle.js', 'utf8'), /upcoming: payments\.slice\(0, 5\)/); // next 5 payments
  assert.match(ui, /data-actual-amount/); // variable bills enter the real amount when paying
  assert.match(ui, /markRecurringPaid\(item, actual\)/);
  assert.match(ui, /data-edit-bill/);
  assert.match(ui, /updateRecurring\(editingBillId/);
});

test('one-time expenses and regular bills use separate save paths', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(ui, /else if \(!editingId && currentKind\(\) !== 'everyday'\) \{\s*result=await window\.DB\.addRecurring/);
  assert.match(ui, /else result=await window\.DB\.saveExpense\(entry\)/);
  assert.match(ui, /amount_type:currentAmountType\(\)/);
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /async rememberExpenseCategory/);
  assert.match(db, /async listExpenseCategories/);
  assert.match(db, /kind: 'expenses', op: update \? 'update' : 'add'/);
  assert.match(db, /kind: 'categories', op: 'remember'/);
});

test('money lent section toggles both ways and offers privacy choices', () => {
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  for (const label of ['Money lent', 'loan-section', 'loan-toggle', 'loan-card', 'loan-progress', 'Just me', 'Household', 'Record repayment', 'Mark recovered', 'Recovered', 'left']) {
    assert.ok(ui.includes(label), label);
  }
  assert.match(ui, /aria-expanded="\$\{loansOpen\}"/);
  assert.match(ui, /loansOpen \? 'Hide' : 'Show'/);
  assert.match(ui, /let loansOpen = false/);
  const db = fs.readFileSync('js/db.js', 'utf8');
  for (const method of ['listLoans', 'addLoan', 'addLoanRepayment', 'markLoanRecovered', 'updateRecurring']) {
    assert.match(db, new RegExp(`async ${method}\\(`), method);
  }
  assert.match(db, /household_loans/);
  assert.match(db, /household_loan_repayments/);
  assert.match(db, /idempotency_key: uuid\(\)/);
});

// Minimal chainable Supabase stub: every builder method returns the chain and
// awaiting it resolves through the handler with (table, op, payload).
function mockDb(handler) {
  const calls = [];
  const window = {
    APP_CONFIG: {},
    Settle: { nextRecurring: () => '2027-02-01' },
    Region: { money: value => '$' + value }
  };
  load('js/db.js', { window, navigator: { onLine: true }, console, crypto: require('node:crypto').webcrypto });
  window.supabaseClient = {
    from(table) {
      const state = { table, op: 'select', payload: null };
      const chain = {};
      for (const method of ['select', 'eq', 'order', 'limit', 'not', 'is', 'single', 'maybeSingle']) chain[method] = () => chain;
      for (const method of ['insert', 'update', 'upsert', 'delete']) {
        chain[method] = payload => { state.op = method; state.payload = payload; return chain; };
      }
      chain.then = resolve => { calls.push({ ...state }); resolve(handler(state, calls)); };
      return chain;
    }
  };
  window.DB.currentUser = { id: 'u1' };
  window.DB.currentHouseholdId = 'h1';
  window.DB.currentPersonName = 'Asha';
  window.DB.members = [{ user_id: 'u1', display_name: 'Asha' }];
  return { DB: window.DB, calls };
}

test('addRecurring sends amount_type and retries without it on an older database', async () => {
  let billInserts = 0;
  const { DB, calls } = mockDb(state => {
    if (state.table === 'recurring_expenses' && state.op === 'insert') {
      billInserts += 1;
      if (billInserts === 1) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'amount_type' column" } };
    }
    return { data: [{ id: 'x' }], error: null };
  });
  const saved = await DB.addRecurring({ description: 'Electricity', category: 'Electricity', amount: 120, paid_by: 'Asha', next_due: '2020-01-01', anchor_date: '2020-01-01', billing_cycle: 'monthly', amount_type: 'variable' });
  assert.equal(saved.amount_type, 'variable');
  const inserts = calls.filter(c => c.table === 'recurring_expenses' && c.op === 'insert');
  assert.equal(inserts.length, 2);
  assert.equal(inserts[0].payload.amount_type, 'variable');
  assert.equal('amount_type' in inserts[1].payload, false);
});

test('markRecurringPaid records the actual amount for a variable bill', async () => {
  const { DB, calls } = mockDb(() => ({ data: [{ id: 'bill1' }], error: null }));
  const item = { id: 'bill1', description: 'Electricity', category: 'Electricity', amount: 120, amount_type: 'variable', paid_by: 'Asha', next_due: '2027-01-01', billing_cycle: 'monthly', day_of_month: 1, is_active: true };
  await DB.markRecurringPaid(item, '87.50');
  const expense = calls.find(c => c.table === 'household_expenses' && c.op === 'insert');
  assert.equal(expense.payload.amount, 87.5);
  assert.equal(expense.payload.recurring_id, 'bill1');
  assert.equal(expense.payload.spent_on, '2027-01-01');
  const advance = calls.find(c => c.table === 'recurring_expenses' && c.op === 'update');
  assert.equal(advance.payload.next_due, '2027-02-01');
  await assert.rejects(() => DB.markRecurringPaid(item, 0), /actually paid/);
});

test('loans degrade to null when the tables are missing and total repayments otherwise', async () => {
  const missing = mockDb(() => ({ data: null, error: { code: 'PGRST205', message: 'table not found' } }));
  assert.equal(await missing.DB.listLoans(), null);

  const { DB } = mockDb(state => {
    if (state.table === 'household_loans') return { data: [{ id: 'l1', borrower_name: 'Sam', relationship: 'friend', amount: 200, lent_on: '2026-12-01', due_on: null, privacy_scope: 'private', recovered_at: null }], error: null };
    if (state.table === 'household_loan_repayments') return { data: [{ id: 'r1', loan_id: 'l1', amount: 75, paid_on: '2026-12-10' }], error: null };
    return { data: [], error: null };
  });
  const loans = await DB.listLoans();
  assert.equal(loans[0].repaid_amount, 75);
  assert.equal(loans[0].remaining_amount, 125);
});

test('markLoanRecovered records the remaining amount as a repayment', async () => {
  const { DB, calls } = mockDb(() => ({ data: [{ id: 'x' }], error: null }));
  await DB.markLoanRecovered({ id: 'l1', amount: 200, remaining_amount: 125 });
  const repayment = calls.find(c => c.table === 'household_loan_repayments' && c.op === 'insert');
  assert.equal(repayment.payload.amount, 125);
  assert.equal(repayment.payload.loan_id, 'l1');
  assert.ok(repayment.payload.idempotency_key);
  await assert.rejects(() => DB.addLoan({ borrower_name: 'Sam', amount: 50, lent_on: '2026-12-10', due_on: '2026-12-01' }), /due back/);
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

test('recurring offline payment remains unique per bill and due date', () => {
  const migration = fs.readFileSync('supabase/migrations/20261225091602_expense_settle_up_recurring.sql', 'utf8');
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(migration, /household_expenses_recurring_once[\s\S]*?\(recurring_id, spent_on\)/i);
  assert.match(db, /\.eq\('next_due', old_due\)/);
  assert.match(db, /insertError\.code !== '23505'/);
});
