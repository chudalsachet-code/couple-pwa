'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ai = fs.readFileSync(path.join(__dirname, '../js/ai.js'), 'utf8');
const db = fs.readFileSync(path.join(__dirname, '../js/db.js'), 'utf8');

test('AI destructive and money-rewriting tools need the person\'s own confirmation tap', () => {
  assert.match(ai, /AIGuard\?\.needsConfirmation\?\.\(name\)/);
  assert.match(ai, /window\.UI\.confirm\(`The AI wants to/);
  assert.match(ai, /Cancelled by you — nothing was changed/);
  assert.match(ai, /the app itself shows the person a confirmation sheet/);
  assert.match(ai, /Settlement records cannot be (edited|deleted) by the AI/);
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
  assert.match(db, /async addShift\(shift,[^)]*\{[^}]*\}[^)]*\)[\s\S]*?assertNoShiftOverlap\(shift\)/);
  assert.match(db, /async updateShift\(id, patch\)[\s\S]*?assertNoShiftOverlap\(proposed, id\)/);
  assert.match(db, /Shift conflict: this overlaps[\s\S]*?No changes were saved\./);
});

test('AI write actions attach guarded Undo metadata and render Undo controls', () => {
  assert.match(ai, /function performUndo\(action\)/);
  assert.match(ai, /function handleUndo\(message, button\)/);
  assert.match(ai, /data-undo-index/);
  assert.match(ai, /restore_shift_update/);
  assert.match(ai, /restore_expense_update/);
  assert.match(ai, /delete_added_shopping_items/);
  assert.match(ai, /This shift has changed since the AI edit/);
});

test('AI destructive actions return every candidate instead of choosing the first duplicate', () => {
  assert.match(ai, /ambiguous_matches/);
  assert.match(ai, /matching shifts\. Nothing was deleted/);
  assert.match(ai, /matching reminders\. Nothing was deleted/);
  assert.match(ai, /matching expenses\. Nothing was deleted/);
  assert.match(ai, /exact matches\. No item was removed/);
  assert.match(ai, /selected exact ID/);
});

test('shift and reminder logic is uses the household time zone', () => {
  assert.match(ai, /\$\{window\.Region\.timeZone\(\)\} wall time/);
  assert.match(ai, /parseLocalDateTime\(args\.remind_at\)/);
});


test('batch shift Undo captures every mutable shift field from the created row', () => {
  assert.match(ai, /undoItems\.push\(\{ id: created\.id, expected: shiftUndoSnapshot\(created\) \}\)/);
  assert.match(ai, /items: undoItems/);
  assert.match(ai, /const SHIFT_UNDO_FIELDS = \['shift_date', 'person', 'company', 'label', 'start_time', 'end_time', 'entry_type', 'color'\]/);
});

test('delete_shift treats an explicit ID as authoritative and rejects conflicting criteria', () => {
  assert.match(ai, /const requestedId = String\(args\.shift_id \|\| ''\)\.trim\(\)/);
  assert.match(ai, /if \(requestedId\) \{[\s\S]*?matches = own\.filter\(s => String\(s\.id\) === requestedId\)/);
  assert.match(ai, /The supplied shift ID does not match the other shift details/);
});
