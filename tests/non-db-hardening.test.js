'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const load = (file, extra = {}) => {
  const window = { ...extra };
  vm.runInNewContext(read(file), { window });
  return window;
};
const id = n => `00000000-0000-4000-8000-00000000000${n}`;
const bundle = extra => JSON.stringify({ format: 'the-roster-export', version: 1, ...extra });

test('Robot 1 is a cute SVG robot with no GLB or Three.js load', () => {
  const source = read('js/widget.js');
  assert.doesNotMatch(source, /3d-robot-toy/);
  assert.match(source, /bot-cheek/);
  assert.match(source, /bot-arm-wave/);
  assert.match(source, /bot-antenna/);
  assert.match(source, /current === 'classic'/);
  // Saved style ids and storage keys are unchanged.
  assert.match(source, /classic: \{ name: 'Robot 1' \}/);
  assert.match(source, /couple_pwa_ai_widget_/);
  const css = read('ai.css');
  assert.match(css, /@keyframes bot-wave/);
  assert.match(css, /prefers-reduced-motion:reduce[\s\S]*ai-bot/);
});

test('picker uses SVG thumbnails; GLB loads only for a selected GLB style, with fallback', () => {
  const source = read('js/widget.js');
  assert.doesNotMatch(source, /renderPickerThumbnails|toDataURL/);
  assert.match(source, /bot-svg-fallback/);
  assert.match(source, /MODEL_LOAD_TIMEOUT_MS/);
  assert.match(source, /keeping the SVG fallback/);
  assert.match(source, /disposeObject/);
  assert.match(source, /boneTexture/);
});

test('service worker preserves the model cache and verifies the core shell', async () => {
  const source = read('sw.js');
  assert.match(source, /MODEL_CACHE = 'couple-pwa-models-v1'/);
  assert.match(source, /CORE_SHELL/);
  assert.match(source, /CORE_SHELL\.every/);

  const listeners = {};
  const deleted = [];
  const self = {
    location: { origin: 'https://roster.example' },
    registration: { scope: 'https://roster.example/app/' },
    addEventListener: (name, cb) => { listeners[name] = cb; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async () => null }
  };
  const caches = {
    open: async () => ({ put: async () => {}, match: async () => null, keys: async () => [], delete: async () => true }),
    match: async () => null,
    keys: async () => ['couple-pwa-v84', 'couple-pwa-v85', 'couple-pwa-models-v1', 'someone-elses-cache'],
    delete: async key => { deleted.push(key); return true; }
  };
  const context = vm.createContext({ self, caches, URL, Request, Response, fetch: async () => new Response('x'), setTimeout, clearTimeout });
  vm.runInContext(source, context);
  let lifetime;
  listeners.activate({ waitUntil: promise => { lifetime = promise; } });
  await lifetime;
  assert.deepEqual(deleted, ['couple-pwa-v84']);
});

test('image guard is negation-aware and scoped to the record type', () => {
  const guard = load('js/ai-guard.js').AIGuard;
  assert.match(guard.blockedForImage('add_shifts_batch', "Don't add these, just read them"), /Nothing was changed/);
  assert.match(guard.blockedForImage('add_expense', 'Add these shifts'), /Nothing was changed/);
  assert.equal(guard.blockedForImage('add_shifts_batch', 'Add these shifts'), '');
  assert.equal(guard.blockedForImage('add_expense', 'Add this expense from the receipt'), '');
  assert.match(guard.blockedForImage('delete_shift', 'Only summarise this roster'), /Nothing was changed/);
  assert.equal(guard.needsConfirmation('delete_expense'), true);
  assert.equal(guard.needsConfirmation('update_expense'), true);
  assert.equal(guard.needsConfirmation('add_expense'), false);
  assert.equal(guard.needsConfirmation('get_roster'), false);
});

test('import validation rejects crafted money records and forces settlement flags', () => {
  const { plan } = load('js/data-import.js').DataImport;
  const expense = extra => bundle({ expenses: [{ id: id(1), description: 'Groceries', amount: 50, spent_on: '2026-01-01', ...extra }] });
  assert.throws(() => plan(expense({ amount: -5 }), ['expenses']), /damaged/);
  assert.throws(() => plan(expense({ amount: 1e12 }), ['expenses']), /damaged/);
  assert.throws(() => plan(expense({ spent_on: '2026-02-31' }), ['expenses']), /damaged/);
  assert.throws(() => plan(expense({ description: 'x'.repeat(500) }), ['expenses']), /damaged/);
  const forced = plan(expense({ is_settlement: true, settled_at: '2026-01-02' }), ['expenses']);
  assert.equal(forced.sections[0].rows[0].is_settlement, false);
  assert.equal('settled_at' in forced.sections[0].rows[0], false);
  const settlement = plan(bundle({ settlements: [{ id: id(2), description: 'Settle', amount: 25, spent_on: '2026-01-03', is_settlement: false }] }), ['settlements']);
  assert.equal(settlement.sections[0].rows[0].is_settlement, true);
  assert.throws(() => plan(bundle({ shifts: [{ id: id(3), shift_date: '2026-01-01', color: 'red;evil' }] }), ['shifts']), /damaged/);
  assert.throws(() => plan(bundle({ loans: [{ id: id(4), borrower_name: 'Sam', amount: 100, lent_on: '2026-01-01', privacy_scope: 'public' }] }), ['loans']), /damaged/);
  assert.throws(() => plan(bundle({ loan_repayments: [{ id: id(5), loan_id: 'not-a-uuid', amount: 10, paid_on: '2026-01-01' }] }), ['loans']), /damaged/);
  assert.throws(() => plan('x'.repeat(5 * 1024 * 1024 + 1), ['expenses']), /too large/);
});

test('CSV exporters neutralise spreadsheet formulas in text cells', () => {
  for (const file of ['js/pay-utils.js', 'js/home.js']) {
    assert.match(read(file), /replace\(\/\^.*\(\[=\+\\-@\]\)/, file);
  }
});

test('sign-out is local-scope and auth fields declare autocomplete', () => {
  for (const file of ['js/db.js', 'js/app.js']) {
    assert.doesNotMatch(read(file), /auth\.signOut\(\)/, file);
    assert.match(read(file), /auth\.signOut\(\{ scope: 'local' \}\)/, file);
  }
  const html = read('index.html');
  assert.match(html, /id="login-email"[^>]*autocomplete="username"/);
  assert.match(html, /id="login-password"[^>]*autocomplete="current-password"/);
  assert.match(html, /id="signup-email"[^>]*autocomplete="email"/);
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.lang, 'en-AU');
  assert.equal(manifest.theme_color, '#f2f2f7');
  assert.equal(manifest.background_color, '#f2f2f7');
});

test('AI undo snapshot keeps split, settlement and recurring fields', () => {
  const ai = read('js/ai.js');
  assert.match(ai, /EXPENSE_UNDO_FIELDS = \[[^\]]*'split_between', 'is_settlement', 'recurring_id'/);
  assert.match(ai, /error\.completedActions = completedActions/);
  assert.match(ai, /Check the voice text, then tap Send/);
  assert.doesNotMatch(ai, /if \(transcript\) handleSend\(transcript\)/);
});
