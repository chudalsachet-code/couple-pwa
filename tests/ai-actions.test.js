const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
for (const file of ['js/ai-actions.js', 'js/ai-guard.js', 'js/settle.js']) vm.runInContext(fs.readFileSync(file, 'utf8'), vm.createContext({ window }));
const { normalise, run, payslipRows, label } = window.AIActions;
const plain = v => JSON.parse(JSON.stringify(v));

test('incomplete or unknown suggestions get no button', () => {
  const out = normalise([
    { type: 'delete_everything' },
    { type: 'add_shift', date: '2027-01-01', start_time: '9am', end_time: '17:00', title: 'Cafe' },
    { type: 'add_expense', title: 'Free', amount: 0 },
    { type: 'add_shopping', names: ['Eggs', 'Eggs', ' '] }
  ]);
  assert.deepStrictEqual(plain(out), [{ type: 'add_shopping', names: ['Eggs'] }]);
  assert.strictEqual(label(out[0]), 'Add to shopping: Eggs');
});

test('buttons call the database helpers, skipping items already listed', async () => {
  const calls = [];
  const db = {
    currentPersonName: 'Ana', members: [{ user_id: 'a' }, { user_id: 'b' }],
    listShopping: async () => [{ name: 'milk', checked: false }],
    addShopping: async n => calls.push(['shop', n]),
    addShift: async s => calls.push(['shift', s.entry_type, s.company]),
    saveExpense: async e => calls.push(['expense', e.paid_by, plain(e.split_between ?? null)])
  };
  for (const s of normalise([
    { type: 'add_shopping', names: ['Milk', 'Rice'] },
    { type: 'add_shift', date: '2027-01-01', start_time: '09:00', end_time: '17:00', title: 'Cafe' },
    { type: 'split_expense', title: 'Power', amount: 90 }
  ])) await run(s, db);
  assert.deepStrictEqual(calls, [['shop', 'Rice'], ['shift', 'Shift', 'Cafe'], ['expense', 'Ana', ['a', 'b']]]);
});

test('payslip variance, payslip notes are not spending, and photo turns may only suggest or compare', () => {
  const rows = payslipRows({ total_hours: 38, known_gross_estimate: 1000 }, { payslip_gross: 950.5 });
  assert.deepStrictEqual(plain(rows.map(r => r.difference)), [null, -49.5]);
  assert.strictEqual(window.Settle.isSpending({ category: 'Payslip note' }), false);
  assert.strictEqual(window.AIGuard.blockedForImage('compare_payslip', 'check this'), '');
  assert.strictEqual(window.AIGuard.blockedForImage('suggest_actions', ''), '');
  assert.ok(window.AIGuard.blockedForImage('add_shift', 'check this payslip'));
});
