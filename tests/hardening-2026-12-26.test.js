'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const exists = rel => fs.existsSync(path.join(root, rel.replace(/^\.\//, '')));

test('every asset referenced by index.html, sw.js and manifest.json exists', () => {
  const html = read('index.html');
  for (const [, ref] of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)) {
    assert.ok(exists(ref), `index.html references missing ${ref}`);
  }
  const sw = read('sw.js');
  const shell = sw.match(/const APP_SHELL = \[([\s\S]*?)\];/)[1];
  for (const [, ref] of shell.matchAll(/'(\.\/[^']*)'/g)) {
    if (ref === './') continue;
    assert.ok(exists(ref), `sw.js APP_SHELL references missing ${ref}`);
  }
  const manifest = JSON.parse(read('manifest.json'));
  for (const icon of manifest.icons) assert.ok(exists(icon.src), `manifest icon missing ${icon.src}`);
  for (const shot of manifest.screenshots || []) assert.ok(exists(shot.src), `manifest screenshot missing ${shot.src}`);
});

test('service worker precache is best-effort, core-verified and cache-scoped', () => {
  const sw = read('sw.js');
  assert.doesNotMatch(sw, /cache\.addAll/);
  assert.match(sw, /CORE_SHELL/);
  assert.doesNotMatch(sw, /coreReady\) return self\.skipWaiting/, 'install must not auto-skipWaiting (races Update banner)');
  assert.match(sw, /event\.data\?\.type === 'SKIP_WAITING'/, 'SW handles SKIP_WAITING message');
  const appJs = read('js/app.js');
  assert.match(appJs, /postMessage\(\{ type: 'SKIP_WAITING' \}\)/, 'app posts matching SKIP_WAITING type');
  assert.match(appJs, /addEventListener\('controllerchange', reloadOnce\)/, 'controllerchange reloads once');
  assert.match(appJs, /setTimeout\(reloadOnce, 3000\)/, 'fallback reload if controllerchange never fires');
  assert.match(sw, /key\.startsWith\('couple-pwa-'\) && key !== CACHE_NAME/);
  assert.match(sw, /const network = fetch\(request\); \/\/ cache copy must survive slow navigations/);
  assert.match(sw, /RUNTIME_CACHE_LIMIT/);
  assert.match(sw, /couple-pwa-v236/);
});

const guardSandbox = { window: {} };
vm.runInNewContext(read('js/ai-guard.js'), guardSandbox);
const guard = guardSandbox.window.AIGuard;

test('photo guard respects negation and noun scope', () => {
  assert.match(guard.blockedForImage('add_shifts_batch', "Don't add these, just read them"), /Nothing was changed/);
  assert.match(guard.blockedForImage('add_expense', 'Add these shifts'), /Nothing was changed/);
  assert.equal(guard.blockedForImage('add_shifts_batch', 'Add these shifts'), '');
  assert.equal(guard.blockedForImage('add_expense', 'Add this expense from the receipt'), '');
});

test('destructive and money tools need confirmation; voice never auto-sends', () => {
  for (const tool of ['delete_shift', 'delete_expense', 'remove_shopping_item', 'update_expense']) {
    assert.equal(guard.needsConfirmation(tool), true, tool);
  }
  for (const tool of ['add_shift', 'get_roster', 'update_shift']) {
    assert.equal(guard.needsConfirmation(tool), false, tool);
  }
  const ai = read('js/ai.js');
  assert.match(ai, /AIGuard\.needsConfirmation\(call\.name\)/);
  assert.match(ai, /UI\.confirm\(/);
  assert.doesNotMatch(ai, /handleSend\(transcript\)/);
  assert.match(ai, /'split_between'\]/);
  assert.match(ai, /is_settlement\)throw new Error\('Settlement payments cannot be edited/);
});

test('CSV exporters neutralise spreadsheet formulas', () => {
  for (const file of ['js/pay-utils.js', 'js/home.js', 'js/admin.js']) {
    assert.match(read(file), /neutralise|Cells starting with/, file);
  }
});

test('sign-out is local-scope only', () => {
  for (const file of ['js/db.js', 'js/app.js']) {
    const src = read(file);
    assert.doesNotMatch(src, /\.auth\.signOut\(\)/, file);
    assert.match(src, /\.auth\.signOut\(\{ scope: 'local' \}\)/, file);
  }
});

test('offline queue fails closed on unknown kind/op and checks affected rows', () => {
  const db = read('js/db.js');
  assert.match(db, /Unsupported queued write/);
  assert.match(db, /affected\?\.length/);
});

test('settle balances skip invalid amounts and unknown split members', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('js/settle.js'), sandbox);
  const members = ['a', 'b'].map(id => ({ user_id: id, display_name: id.toUpperCase() }));
  const total = sandbox.window.Settle.balances([
    { amount: 'oops', paid_by: 'A', split_between: ['a', 'b'] },
    { amount: -5, paid_by: 'A', split_between: ['a', 'b'] },
    { amount: 10, paid_by: 'A', split_between: ['a', 'ghost'] },
    { amount: 10, paid_by: 'A', split_between: ['a', 'b'] }
  ], members);
  assert.equal(total.get('a'), 500);
  assert.equal(total.get('b'), -500);
  assert.equal(total.has('ghost'), false);
  const due = sandbox.window.Settle.dueSummary(
    [{ is_active: true, next_due: '2026-12-27', amount: 'oops', covered_amount: null }], '2026-12-26');
  assert.equal(due.totalCents, 0);
});

test('auth inputs have autocomplete and nav exposes aria-current', () => {
  const html = read('index.html');
  assert.match(html, /id="login-email"[^>]*autocomplete="username"/);
  assert.match(html, /id="login-password"[^>]*autocomplete="current-password"/);
  assert.match(html, /id="signup-display-name"[^>]*autocomplete="name"/);
  assert.match(html, /aria-current="page"/);
  assert.match(read('js/app.js'), /setAttribute\('aria-current', 'page'\)/);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.lang, 'en-AU');
  assert.equal(manifest.theme_color, '#f2f2f7');
});
