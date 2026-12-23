'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ai = fs.readFileSync(path.join(__dirname, '../js/ai.js'), 'utf8');
const db = fs.readFileSync(path.join(__dirname, '../js/db.js'), 'utf8');
const proxy = fs.readFileSync(path.join(__dirname, '../supabase/functions/gemini-proxy/index.ts'), 'utf8');

test('AI write flow has no pending confirmation state or confirm button', () => {
  assert.doesNotMatch(ai, /pendingConfirmation|requires_confirmation|confirmPendingAction|Confirm change/);
  assert.match(ai, /execute it immediately; do not ask for a second confirmation/);
});

test('AI add, edit, delete and remove tools call the authenticated DB methods directly', () => {
  for (const method of [
    'db.addShift(', 'db.updateShift(', 'db.deleteShift(',
    'db.addShopping(', 'db.deleteShopping(', 'db.toggleShopping(',
    'db.saveReminder(', 'db.deleteReminder(',
    'db.saveExpense(', 'db.deleteExpense('
  ]) assert.ok(ai.includes(method), 'missing direct write call: ' + method);
});

test('AI prompt and proxy preserve strict shift conflict handling', () => {
  assert.match(ai, /If it reports a conflict, do not retry, overwrite, or ignore it/);
  assert.match(proxy, /if a conflict is returned, do not overwrite, retry around it, or ignore it/);
  assert.match(db, /async addShift\(shift\)[\s\S]*?assertNoShiftOverlap\(shift\)/);
  assert.match(db, /async updateShift\(id, patch\)[\s\S]*?assertNoShiftOverlap\(proposed, id\)/);
  assert.match(db, /Shift conflict: this overlaps[\s\S]*?No changes were saved\./);
});
