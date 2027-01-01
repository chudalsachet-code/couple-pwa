'use strict';

// Hygiene guards (audit area 5): dead code, console noise, broken asset
// references, and route/export wiring. Source-level checks only.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = file => fs.existsSync(path.join(root, file));
const list = (dir, ext) => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext));

const index = read('index.html');
const sw = read('sw.js');
const indexRefs = [...index.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map(m => m[1]);
const shellRefs = [...sw.split('CORE_SHELL')[0].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean);

test('no debug console noise in app code (warn/error diagnostics stay)', () => {
  for (const file of [...list('js', '.js').map(f => `js/${f}`), 'sw.js']) {
    assert.doesNotMatch(read(file), /console\.(log|debug|info|trace)\s*\(/, file);
  }
});

test('every local asset referenced by index, manifest and the SW shell exists', () => {
  for (const ref of [...indexRefs, ...shellRefs]) assert.ok(exists(ref), `missing ${ref}`);
  const manifest = JSON.parse(read('manifest.json'));
  const icons = [...manifest.icons, ...manifest.shortcuts.flatMap(s => s.icons)];
  for (const icon of icons) assert.ok(exists(icon.src.replace('./', '')), `missing ${icon.src}`);
});

test('index assets are all in the service-worker shell (offline parity)', () => {
  for (const ref of indexRefs) assert.ok(shellRefs.includes(ref), `${ref} not precached`);
});

test('no orphan stylesheets; unloaded sheets/scripts are comment-only stubs', () => {
  for (const css of list('.', '.css')) {
    if (indexRefs.includes(css)) continue;
    const code = read(css).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    assert.equal(code, '', `${css} has rules but is never loaded`);
  }
  for (const js of list('js', '.js')) {
    if (indexRefs.includes(`js/${js}`)) continue;
    const code = read(`js/${js}`).replace(/\/\/[^\n]*/g, '').trim();
    assert.equal(code, '', `js/${js} has code but is never loaded`);
  }
});

test('merged stylesheets stay merged (cascade order preserved by concatenation)', () => {
  // ui-refresh + roster-refresh + home were adjacent; ios + luxe were adjacent.
  for (const gone of ['roster-refresh.css', 'home.css', 'luxe.css']) {
    assert.ok(!indexRefs.includes(gone), `${gone} relinked`);
    assert.ok(!shellRefs.includes(gone), `${gone} back in APP_SHELL`);
  }
  assert.match(read('ui-refresh.css'), /merged: roster-refresh\.css/);
  assert.match(read('ui-refresh.css'), /merged: home\.css/);
  assert.match(read('ios.css'), /merged: luxe\.css/);
  const order = ['styles.css', 'pay.css', 'ai.css', 'ui-refresh.css', 'theme.css', 'ios.css', 'mobile.css', 'sunlit.css', 'themes.css']
    .map(f => index.indexOf(`./${f}`));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('removed dead helpers stay removed', () => {
  const all = list('js', '.js').map(f => read(`js/${f}`)).join('\n');
  for (const name of ['todayLocalStr', 'buildHourOptions', 'buildMinOptions', 'isRetiredModel', 'extractParts', 'checkDueReminders']) {
    assert.doesNotMatch(all, new RegExp(`\\b${name}\\b`), name);
  }
});

test('reported app version matches the service-worker cache version', () => {
  const cache = sw.match(/couple-pwa-(v\d+)/)[1];
  assert.equal(read('js/account.js').match(/APP_VERSION = '(v\d+)'/)[1], cache);
});

test('manifest shortcuts and share target land on routes app.js handles', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const app = read('js/app.js');
  const tabs = app.match(/const TABS = \[([^\]]+)\]/)[1];
  for (const shortcut of manifest.shortcuts) {
    const params = new URLSearchParams(shortcut.url.split('?')[1] || '');
    if (params.has('tab')) assert.match(tabs, new RegExp(`'${params.get('tab')}'`), shortcut.url);
    if (params.has('ai')) assert.match(app, /params\.get\('ai'\) === 'open'/);
    if (params.get('action') === 'add') assert.match(app, /params\.get\('action'\) === 'add'/);
  }
  const shareKeys = Object.values(manifest.share_target.params);
  for (const key of shareKeys) assert.match(read('js/share-route.js'), new RegExp(`'${key}'`), key);
  assert.match(app, /ShareRoute\.parse\(params\)/);
  assert.match(app, /prefillShared\(shared\)/);
});

test('export/import flows stay wired end to end', () => {
  assert.match(read('js/account.js'), /db\.exportHousehold\(\)/);
  assert.match(read('js/db.js'), /async exportHousehold\(\)/);
  assert.match(read('js/admin.js'), /exportAccounts\(\)/);
  assert.match(read('js/home.js'), /PayUtils\.exportICS\(rows\)/);
  assert.doesNotMatch(read('js/pay.js'), /pay-export|Export this month/); // v266: Pay box removed, export stays elsewhere
  assert.match(read('js/transfers.js'), /PayUtils\.exportCSV\(/);
  assert.match(read('js/pay-utils.js'), /window\.ICS\.build\(/);
  assert.match(read('js/roster.js'), /data-ics-export/);
  assert.match(read('js/roster.js'), /window\.DB\.importShifts\(entries\)/);
  assert.match(read('js/ics.js'), /window\.ICS = Object\.freeze\(\{ build, parse, rowId \}\)/);
});

test('widget, weather and reminders globals are defined and used', () => {
  assert.match(read('js/widget.js'), /window\.AIBot = \{/);
  assert.match(read('js/app.js'), /window\.AIBot\?\./);
  assert.match(read('js/weather.js'), /window\.Weather = Object\.freeze\(\{ load, TTL, reversePlace, timezonePlace, condition \}\)/);
  assert.match(read('js/roster.js'), /window\.Weather\.load\(/);
  assert.match(read('js/reminders.js'), /window\.RemindersView = \{ render/);
  assert.match(read('js/app.js'), /window\.RemindersView\.render\(\)/);
  assert.doesNotMatch(read('js/reminders.js'), /\balert\(/);
});
