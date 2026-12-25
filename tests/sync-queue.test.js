const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

function load(...files) {
  const window = {};
  const context = vm.createContext({ window, Intl, Date, TextEncoder, crypto: globalThis.crypto, navigator: { onLine: true }, indexedDB: undefined, console });
  window.Region = { holidayName: () => '', timeZone: () => 'Australia/Melbourne' };
  for (const file of files) vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  return window;
}
const memory = () => {
  const map = new Map();
  return { map, all: async () => [...map.values()].map(v => ({ ...v })), put: async e => { map.set(e.key, { ...e }); }, remove: async k => { map.delete(k); } };
};
const queueFor = () => load('js/offline-queue.js').OfflineQueue.create(memory());
const add = id => ({ kind: 'shopping', op: 'add', id, owner: 'me', data: { id, name: id } });
const plain = v => JSON.parse(JSON.stringify(v));

test('queued writes are sent in the order they were made', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add(add('b'));
  await queue.add({ kind: 'shopping', op: 'toggle', id: 'a', owner: 'me', data: { checked: true } });
  const sent = [];
  await queue.flush('me', async e => sent.push(`${e.op}:${e.id}`));
  assert.deepStrictEqual(sent, ['add:a', 'add:b', 'toggle:a']);
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('duplicates are suppressed and add-then-delete sends nothing', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add(add('a'));
  assert.strictEqual((await queue.list('me')).length, 1);
  await queue.add({ kind: 'shopping', op: 'delete', id: 'a', owner: 'me' });
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('a lost connection keeps the rest, a refusal drops only that write', async () => {
  const queue = queueFor();
  for (const id of ['a', 'b', 'c']) await queue.add(add(id));
  const first = await queue.flush('me', async e => {
    if (e.id === 'a') throw new Error('not allowed');
    if (e.id === 'b') throw new Error('TypeError: Failed to fetch');
  });
  assert.strictEqual(first.failed.length, 1);
  assert.deepStrictEqual(plain((await queue.list('me')).map(e => e.id)), ['b', 'c']);
});

test('two flushes at once send each write once, and other accounts are left alone', async () => {
  const queue = queueFor();
  await queue.add(add('a'));
  await queue.add({ ...add('z'), owner: 'someone-else' });
  const sent = [];
  const send = async e => { sent.push(e.id); };
  await Promise.all([queue.flush('me', send), queue.flush('me', send)]);
  assert.deepStrictEqual(sent, ['a']);
  assert.strictEqual((await queue.list('someone-else')).length, 1);
});

test('queued writes show in the list before they are sent', async () => {
  const queue = queueFor();
  await queue.add(add('new'));
  await queue.add({ kind: 'shopping', op: 'delete', id: 'old', owner: 'me' });
  const rows = await queue.overlay('me', 'shopping', [{ id: 'old' }, { id: 'kept' }]);
  assert.deepStrictEqual(plain(rows.map(r => r.id)), ['kept', 'new']);
});

test('live changes are limited to the household and announced as one event', () => {
  const db = fs.readFileSync('js/db.js', 'utf8');
  assert.match(db, /filter: `household_id=eq\.\$\{household\}`/);
  assert.match(db, /new CustomEvent\('household:changed'/);
  assert.doesNotMatch(fs.readFileSync('js/app.js', 'utf8'), /setInterval/);
});
