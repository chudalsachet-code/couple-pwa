'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('expense form fully resets after save, cancel, back and tap-outside', () => {
  const exp = read('js/expenses.js');
  const reset = exp.slice(exp.indexOf('const resetExpenseForm ='), exp.indexOf('resetExpenseFormFn = resetExpenseForm;'));
  for (const sel of ['#expense-description', '#expense-amount', '#expense-total-amount', '#expense-notes'])
    assert.match(reset, new RegExp(`set\\('${sel}', ''\\)`), sel + ' cleared');
  assert.match(reset, /set\('#expense-payments-made', '0'\)/);
  assert.match(reset, /set\('#expense-date', localDate\(\)\)/, 'date back to today');
  assert.match(reset, /set\('#expense-cadence', 'monthly'\)/, 'frequency default');
  assert.match(reset, /expense-amount-fixed[\s\S]*?checked = true/, 'Fixed default');
  assert.match(reset, /set\('#expense-category', kind === 'installment' \? 'Afterpay'/, 'category default per kind');
  assert.match(reset, /editingId = null; editingBillId = null;/, 'edit id cleared');
  assert.match(reset, /cat-chip\.is-selected[\s\S]*?remove\('is-selected'\)/, 'chip selection cleared');
  assert.match(reset, /feedback\.textContent = ''/, 'feedback cleared');
  assert.match(reset, /querySelectorAll\('\.field-error'\)/, 'field errors removed');
  assert.match(reset, /delete formEl\.dataset\.saving;/);
  assert.match(reset, /saveBtn\.textContent = 'Save'/);
  assert.match(reset, /applyKind\(kind\)/, 'placeholder/previews refreshed');
  assert.match(reset, /resetPayerSplit\(\)/, 'split ticks + preview cleared');
  // Every exit path resets
  assert.match(exp, /addStep='chooser'; viaChooser=true; resetExpenseForm\(\); window\.UI\.setOpen\('expense',false\); await render\(\);/, 'save success');
  assert.match(exp, /expense-cancel[\s\S]*?resetExpenseForm\(\);window\.UI\.setOpen\('expense',false\)/, 'cancel');
  assert.match(exp, /backBtn\.addEventListener\('click', \(\) => \{\s*resetExpenseForm\(\);/, 'back to chooser');
  assert.match(exp, /onClose:\(\)=>\{[^}]*resetExpenseFormFn\?\.\(\)/, 'tap-outside / sheet close');
  assert.match(exp, /resetExpenseForm\(kind\);/, 'chooser pick starts blank');
  assert.match(exp, /openAdd:\(\)=>\{[^}]*resetExpenseFormFn\?\.\(\)/, 'home quick-add');
  assert.match(exp, /openInstallment:\(\)=>\{[^}]*resetExpenseFormFn\?\.\('installment'\)/);
  // Edit still pre-fills (reset is not called on edit paths)
  assert.match(exp, /data-edit-bill[\s\S]*?expense-description',root\)\.value=bill\.description/);
  assert.doesNotMatch(exp.slice(exp.indexOf("'[data-edit-bill]'"), exp.indexOf("'[data-delete]'")), /resetExpenseForm/);
});

test('name placeholders are clear examples, not a bare Phone', () => {
  const exp = read('js/expenses.js');
  assert.match(exp, /e\.g\. Afterpay, Fridge, Phone plan/);
  assert.match(exp, /e\.g\. Electricity, Rent, Internet/);
  assert.match(exp, /e\.g\. Groceries, Fuel, Eating out/);
  assert.doesNotMatch(exp, /placeholder="Phone"|placeholder = inst \? 'Phone'/);
  assert.match(exp, /placeholder="Pick or type a category"/);
});

test('SW v191', () => {
  assert.match(read('sw.js'), /couple-pwa-v191/);
  assert.match(read('js/account.js'), /APP_VERSION = 'v191'/);
});
