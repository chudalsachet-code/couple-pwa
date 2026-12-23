const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

function loadDB() {
  const window = { APP_CONFIG: {}, supabaseClient: null };
  const context = { window, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, console, setTimeout, clearTimeout };
  window.window = window;
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/db.js'), 'utf8'), context);
  return window.DB;
}

test('each household member keeps a reserved colour', () => {
  const DB = loadDB();
  DB.members = Array.from({ length: 8 }, (_, i) => ({ display_name: `P${i}`, color_index: i }));
  const colors = DB.members.map((m) => DB.memberColor(m.display_name));
  assert.strictEqual(new Set(colors).size, 8);
  // Choosing someone else's colour falls back to your own; a free colour is kept.
  assert.strictEqual(DB.entryColor({ person: 'P1', color: colors[0] }), colors[1]);
  assert.strictEqual(DB.entryColor({ person: 'P1', color: '#123456' }), '#123456');
});
