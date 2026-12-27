const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p, 'utf8');

test('coming up: own events swipe-delete and tap to edit, partner view only', () => {
  const home = read('js/home.js'), roster = read('js/roster.js'), ui = read('js/ui.js');
  // Ownership matches Roster: owner id OR person name (case-insensitive).
  assert.match(home, /s\.owner_id && s\.owner_id === id/);
  assert.match(home, /toLowerCase\(\) === String\(window\.DB\.currentPersonName/);
  // Own event: hidden delete source the swipe enhancer wraps + confirmation handler.
  assert.match(home, /x\.kind === 'event' && x\.own/);
  assert.match(home, /data-home-delete-upcoming/);
  assert.match(ui, /\['\.hm-event', '\[data-home-delete-upcoming\]'\]/);
  assert.match(home, /homeDelete\('\[data-home-delete-upcoming\]'/);
  assert.match(home, /window\.UI\.confirm\(message\(item\)\)/);
  // Tap own event opens its edit form (with Delete) in Roster.
  assert.match(home, /data-event-id/);
  assert.match(home, /RosterView\?\.openEdit/);
  assert.match(roster, /const openEdit = \(date, id\)/);
  assert.match(roster, /state\.editingShiftId = id/);
  // Partner events: no delete button, labelled View only.
  assert.match(home, /isMine\(s\) \? '' : ' · View only'/);
  assert.match(read('sw.js'), /couple-pwa-v201/);
});
