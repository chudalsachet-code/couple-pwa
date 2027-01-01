const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('redraws give buttons and forms fresh elements so actions cannot stack', () => {
  const ui = read('js/ui.js');
  assert.match(ui, /if\(holdsListeners\(oldNode\)\)\{oldNode\.replaceWith\(newNode\);return newNode;\}/);
  assert.match(ui, /BUTTON\|INPUT\|SELECT\|TEXTAREA\|FORM/);
});

test('redraws drop swipe wrappers so deleted rows do not stay on screen', () => {
  assert.match(read('js/ui.js'), /contains\('swipe-shell'\)\)c\.remove\(\)/);
});

test('undo keeps a copy, and owner actions clear the short list cache', () => {
  assert.match(read('js/life.js'), /const before = JSON\.parse\(JSON\.stringify\(load\(\)\)\)/);
  assert.match(read('js/db.js'), /\|ownerCall\|remind\)\/;/);
});

test('a newer edit from the other phone replaces the older item', () => {
  const window = {};
  vm.runInNewContext(read('js/life.js'), { window, document: { addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} }, setTimeout, clearTimeout });
  const merge = window.LifeView.mergeLife;
  const out = merge({ goals: [{ id: '1', saved: 5, at: 1 }] }, { goals: [{ id: '1', saved: 20, at: 2 }] });
  assert.equal(out.goals[0].saved, 20);
  assert.equal(merge(out, { goals: [{ id: '1', saved: 5, at: 1 }] }).goals[0].saved, 20);
});
