const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function load(path, globals = {}) {
  const context = vm.createContext(globals);
  vm.runInContext(fs.readFileSync(path, 'utf8'), context);
  return context;
}

test('cadence rollovers handle leap days, short months and year boundaries', () => {
  const window = {};
  load('js/settle.js', { window });
  const next = window.Settle.nextRecurring;
  assert.equal(next('2026-12-31', 'daily'), '2027-01-01');
  assert.equal(next('2026-12-28', 'weekly'), '2027-01-04');
  assert.equal(next('2026-12-25', 'fortnightly'), '2027-01-08');
  assert.equal(next('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(next('2027-01-31', 'quarterly', 31), '2027-04-30');
  assert.equal(next('2028-02-29', 'yearly', 29), '2029-02-28');
});

test('loan recovery math sums partial repayments and clamps outstanding to zero', () => {
  const window = {};
  load('js/settle.js', { window });
  const recovery = window.Settle.loanRecovery;
  const partial = recovery({ amount: 500 }, [{ amount: 100 }, { amount: 125.50 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(partial)), {
    principalCents: 50000, repaidCents: 22550, outstandingCents: 27450, progress: 45, recovered: false
  });
  const paid = recovery({ amount: 50 }, [{ amount: 20 }, { amount: 30 }]);
  assert.equal(paid.outstandingCents, 0);
  assert.equal(paid.progress, 100);
  assert.equal(paid.recovered, true);
});

test('offline queue deduplicates expense creates by their stable idempotency key', async () => {
  const store = (() => {
    const map = new Map();
    return { all: async () => [...map.values()], put: async entry => map.set(entry.key, entry), remove: async key => map.delete(key) };
  })();
  const window = {};
  load('js/offline-queue.js', { window });
  const queue = window.OfflineQueue.create(store);
  await queue.add({ owner:'member|house', kind:'expenses', op:'add', id:'row-a', idempotencyKey:'expense-submit-123', data:{id:'row-a',amount:10} });
  await queue.add({ owner:'member|house', kind:'expenses', op:'add', id:'row-b', idempotencyKey:'expense-submit-123', data:{id:'row-b',amount:10} });
  const pending = await queue.list('member|house');
  assert.equal(pending.length, 1);
  assert.equal(pending[0].idempotencyKey, 'expense-submit-123');
  assert.equal(pending[0].data.amount, 10);
});

test('loan RLS is authenticated, household-scoped, creator-private and guarded against suspended accounts', () => {
  const sql = fs.readFileSync('supabase/migrations/20261225200000_expense_idempotency_and_household_loans.sql', 'utf8');
  assert.match(sql, /as \$loan\$/i);
  assert.equal((sql.match(/\$loan\$;/g) || []).length, 2);
  assert.doesNotMatch(sql, /^as \$$|^\$;$/m);
  assert.match(sql, /alter table public\.household_loans enable row level security/i);
  assert.match(sql, /alter table public\.household_loan_repayments enable row level security/i);
  assert.match(sql, /privacy_scope = 'household' or created_by = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /created_by = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /public\.is_household_member\(household_id\)/i);
  assert.match(sql, /household_loans_scope_creator_idx/i);
  assert.match(sql, /household_loan_repayments_loan_date_idx/i);
  assert.match(sql, /as restrictive\s+for all to authenticated using \(private\.account_is_active\(\)\)/i);
  assert.match(sql, /private\.reject_suspended_account_write\(\)/i);
  assert.match(sql, /revoke all on public\.household_loans from anon, public/i);
  assert.match(sql, /grant select, insert, update, delete on public\.household_loans to authenticated/i);
  assert.doesNotMatch(sql, /grant .* to anon/i);
  assert.doesNotMatch(sql, /grant .* to service_role/i);
});

test('loan rollback revokes access without deleting loan or repayment history', () => {
  const down = fs.readFileSync('supabase/rollback/20261225200000_expense_idempotency_and_household_loans.down.sql', 'utf8');
  assert.match(down, /revoke all on public\.household_loans/i);
  assert.match(down, /revoke all on public\.household_loan_repayments/i);
  assert.doesNotMatch(down, /drop table|delete from|truncate/i);
});


test('finance migration guards recurring/category tables and publishes loan tables to realtime', () => {
  const sql = fs.readFileSync('supabase/migrations/20261225200000_expense_idempotency_and_household_loans.sql', 'utf8');
  assert.match(sql, /ARRAY\['recurring_expenses','household_expense_categories'\]/);
  assert.match(sql, /reject_suspended_account_write/);
  assert.match(sql, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.household_loans/i);
  assert.match(sql, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.household_loan_repayments/i);
});

test('fixed bill date validation accepts ISO dates and private loan actions stay out of shared history', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  const ui = fs.readFileSync('js/expenses.js', 'utf8');
  assert.match(db, /!\/\^\\d\{4\}-\\d\{2\}-\\d\{2}\$\/\.test\(record\.next_due/);
  assert.match(db, /record\.privacy_scope !== 'private'.*addHistorySafe/);
  assert.match(db, /loan\.privacy_scope !== 'private'.*addHistorySafe/);
  assert.match(db, /readAll\('household_loans'\), readAll\('household_loan_repayments'\)/);
  assert.match(ui, /form\.dataset\.idempotencyKey \|\|=/);
  assert.match(ui, /form\.dataset\.idempotencyKey\);delete form\.dataset\.idempotencyKey/);
});


test('finance tables remove default TRUNCATE and broad grants before granting least-privilege access', () => {
  const sql = fs.readFileSync('supabase/migrations/20261225210000_harden_finance_table_grants.sql', 'utf8');
  assert.match(sql, /REVOKE ALL ON TABLE[\s\S]*FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.recurring_expenses TO authenticated/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE ON TABLE public\.household_expense_categories TO authenticated/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.household_loans TO authenticated/i);
  assert.match(sql, /GRANT SELECT, INSERT, DELETE ON TABLE public\.household_loan_repayments TO authenticated/i);
  assert.doesNotMatch(sql, /GRANT .* TO anon|GRANT .* TO PUBLIC/i);
  assert.doesNotMatch(sql, /GRANT .* TO service_role/i);
  const down = fs.readFileSync('supabase/rollback/20261225210000_harden_finance_table_grants.down.sql', 'utf8');
  assert.match(down, /REVOKE ALL ON TABLE[\s\S]*FROM PUBLIC, anon, authenticated/i);
  assert.doesNotMatch(down, /DROP TABLE|DELETE FROM|TRUNCATE/i);
});
