const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the database allows one bill, and one payment for it, per name and date', () => {
  const sql = read('supabase/migrations/20270101110000_no_duplicate_bills.sql');
  assert.match(sql, /recurring_expenses_name_due_once[\s\S]*next_due\) where is_active/);
  assert.match(sql, /recurring_expenses_name_start_once[\s\S]*anchor_date\) where is_active/);
  assert.match(sql, /household_expenses_bill_name_once[\s\S]*spent_on\) where recurring_id is not null/);
});

test('the app explains a duplicate bill, reuses its reminder and undoes only its own payment', () => {
  assert.equal(read('js/db.js').match(/throw new Error\(DUPLICATE_BILL\)/g).length, 2);
  assert.match(read('js/db.js'), /r\.title === title && new Date\(r\.remind_at\)\.getTime\(\) === at\)\) return;/);
  assert.match(read('js/premium.js'), /e\.recurring_id === item\.id/);
});
