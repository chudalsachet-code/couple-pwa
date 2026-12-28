'use strict';

// Audit coverage for sw.js + js/offline-queue.js: precache completeness,
// update flow, cache correctness/bounds, navigation fallback, and queue
// idempotency / retry classification / sync-state announcements.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const SCOPE = 'https://example.com/app/';
const plain = v => JSON.parse(JSON.stringify(v));
const tick = () => new Promise(resolve => setImmediate(resolve));

// ---------- service worker harness ----------

function fakeResponse({ status = 200, type = 'text/html', redirected = false, body = 'ok' } = {}) {
  return {
    status, ok: status >= 200 && status < 300, redirected, body,
    headers: { get: name => (name.toLowerCase() === 'content-type' ? type : null) },
    clone() { return fakeResponse({ status, type, redirected, body }); }
  };
}

class FakeCache {
  constructor() { this.map = new Map(); }
  keyOf(request, ignoreSearch) {
    const url = new URL(typeof request === 'string' ? request : request.url, SCOPE);
    if (ignoreSearch) url.search = '';
    return url.href;
  }
  async match(request, options = {}) {
    if (options.ignoreSearch) {
      const wanted = this.keyOf(request, true);
      for (const [key, value] of this.map) if (this.keyOf(key, true) === wanted) return value;
      return undefined;
    }
    return this.map.get(this.keyOf(request));
  }
  async put(request, response) { this.map.set(this.keyOf(request), response); }
  async keys() { return [...this.map.keys()].map(url => ({ url })); }
  async delete(request) { return this.map.delete(this.keyOf(request)); }
}

function loadSw({ fetchImpl, cacheNames = [] } = {}) {
  const handlers = {};
  const timers = [];
  const cachesByName = new Map(cacheNames.map(name => [name, new FakeCache()]));
  const calls = { skipWaiting: 0, claim: 0, openWindow: [], deletedCaches: [] };
  const self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { scope: SCOPE, showNotification: async () => {} },
    location: { origin: 'https://example.com' },
    clients: {
      claim: async () => { calls.claim += 1; },
      matchAll: async () => [],
      openWindow: async url => { calls.openWindow.push(url); return { postMessage() {} }; }
    },
    skipWaiting: async () => { calls.skipWaiting += 1; }
  };
  const caches = {
    open: async name => {
      if (!cachesByName.has(name)) cachesByName.set(name, new FakeCache());
      return cachesByName.get(name);
    },
    keys: async () => [...cachesByName.keys()],
    delete: async name => { calls.deletedCaches.push(name); return cachesByName.delete(name); },
    match: async (request, options) => {
      for (const cache of cachesByName.values()) {
        const hit = await cache.match(request, options);
        if (hit) return hit;
      }
      return undefined;
    }
  };
  const context = vm.createContext({
    self, caches, URL, Response, console,
    fetch: fetchImpl || (async () => fakeResponse()),
    setTimeout: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.cleared = true; }
  });
  vm.runInContext(read('sw.js'), context);
  const fireTimers = ms => { for (const t of timers.filter(t => t.ms === ms && !t.cleared)) t.fn(); };
  const event = extra => ({
    waited: [], response: null,
    waitUntil(p) { this.waited.push(Promise.resolve(p)); },
    respondWith(p) { this.response = Promise.resolve(p); },
    ...extra
  });
  const request = (url, extra = {}) => ({
    method: 'GET', mode: 'cors', url: new URL(url, SCOPE).href,
    headers: { has: () => false }, ...extra
  });
  return { handlers, caches, cachesByName, calls, self, fireTimers, event, request };
}

const shellAssets = () => [...read('sw.js').match(/const APP_SHELL = \[([\s\S]*?)\];/)[1]
  .matchAll(/'(\.\/[^']*)'/g)].map(m => m[1]);
const typeFor = url => url.endsWith('.js') ? 'text/javascript'
  : url.endsWith('.css') ? 'text/css'
  : url.endsWith('.json') ? 'application/json'
  : url.endsWith('.svg') ? 'image/svg+xml'
  : url.endsWith('.png') ? 'image/png' : 'text/html';

// ---------- precache / update flow ----------

test('precache covers every local asset index.html and the manifest reference', () => {
  const shell = new Set(shellAssets());
  for (const [, ref] of read('index.html').matchAll(/(?:src|href)="(\.\/[^"?#]+)"/g)) {
    assert.ok(shell.has(ref), `index.html asset ${ref} missing from APP_SHELL`);
  }
  for (const icon of JSON.parse(read('manifest.json')).icons) {
    assert.ok(shell.has(icon.src), `manifest icon ${icon.src} missing from APP_SHELL`);
  }
  for (const ref of shell) {
    if (ref !== './') assert.ok(fs.existsSync(path.join(root, ref.slice(2))), `APP_SHELL ${ref} does not exist`);
  }
});

test('install precaches without auto skipWaiting; SKIP_WAITING message activates', async () => {
  const sw = loadSw({ fetchImpl: async url => fakeResponse({ type: typeFor(String(url)) }) });
  const install = sw.event();
  sw.handlers.install(install);
  await Promise.all(install.waited);
  assert.strictEqual(sw.calls.skipWaiting, 0, 'install must not race the Update banner');
  const cache = [...sw.cachesByName.values()][0];
  assert.strictEqual(cache.map.size, shellAssets().length);

  const message = sw.event({ data: { type: 'SKIP_WAITING' } });
  sw.handlers.message(message);
  await Promise.all(message.waited);
  assert.strictEqual(sw.calls.skipWaiting, 1);
});

test('install fails (old worker keeps serving) when a core asset cannot precache', async () => {
  const sw = loadSw({
    fetchImpl: async url => {
      if (String(url).endsWith('js/app.js')) throw new Error('Failed to fetch');
      return fakeResponse({ type: typeFor(String(url)) });
    }
  });
  const install = sw.event();
  sw.handlers.install(install);
  await assert.rejects(Promise.all(install.waited), /precache incomplete/);
  assert.strictEqual(sw.calls.skipWaiting, 0);
});

test('precache refuses HTML served in place of a script (SPA-fallback poisoning)', async () => {
  const sw = loadSw({
    fetchImpl: async url => fakeResponse({ type: String(url).endsWith('.js') ? 'text/html' : typeFor(String(url)) })
  });
  const install = sw.event();
  sw.handlers.install(install);
  await assert.rejects(Promise.all(install.waited), /precache incomplete/);
});

test('activate deletes only old couple-pwa caches and still claims if a delete fails', async () => {
  const sw = loadSw({ cacheNames: ['couple-pwa-v1', 'other-app', 'couple-pwa-v222'] });
  const originalDelete = sw.caches.delete;
  sw.caches.delete = async name => {
    if (name === 'couple-pwa-v1') throw new Error('locked');
    return originalDelete(name);
  };
  const activate = sw.event();
  sw.handlers.activate(activate);
  await Promise.all(activate.waited);
  assert.strictEqual(sw.calls.claim, 1);
  assert.ok(sw.cachesByName.has('other-app'));
  assert.ok(sw.cachesByName.has('couple-pwa-v222'));
});

// ---------- fetch handling ----------

test('cross-origin, non-GET and range requests are left alone', () => {
  const sw = loadSw();
  for (const req of [
    sw.request('https://api.example.net/data'),
    sw.request('./js/app.js', { method: 'POST' }),
    sw.request('./js/app.js', { headers: { has: name => name === 'range' } })
  ]) {
    const ev = sw.event({ request: req });
    sw.handlers.fetch(ev);
    assert.strictEqual(ev.response, null);
  }
});

test('offline navigation falls back to the cached shell; offline asset to its copy', async () => {
  const sw = loadSw({ fetchImpl: async () => { throw new Error('Failed to fetch'); } });
  const cache = await sw.caches.open('couple-pwa-v222');
  const shell = fakeResponse({ body: 'shell' });
  const script = fakeResponse({ type: 'text/javascript', body: 'script' });
  await cache.put('./index.html', shell);
  await cache.put('./js/app.js', script);

  const nav = sw.event({ request: sw.request('./?tab=roster', { mode: 'navigate' }) });
  sw.handlers.fetch(nav);
  assert.strictEqual(await nav.response, shell);

  const asset = sw.event({ request: sw.request('./js/app.js') });
  sw.handlers.fetch(asset);
  assert.strictEqual(await asset.response, script);
});

test('slow subresource serves the cached copy, then the network copy still lands in cache', async () => {
  let resolveNetwork;
  const sw = loadSw({ fetchImpl: () => new Promise(resolve => { resolveNetwork = resolve; }) });
  const cache = await sw.caches.open('couple-pwa-v222');
  const stale = fakeResponse({ type: 'text/javascript', body: 'stale' });
  await cache.put('./js/app.js', stale);

  const ev = sw.event({ request: sw.request('./js/app.js') });
  sw.handlers.fetch(ev);
  assert.strictEqual(ev.waited.length, 1, 'cache write is registered with waitUntil up front');
  sw.fireTimers(3500);
  assert.strictEqual(await ev.response, stale);

  resolveNetwork(fakeResponse({ type: 'text/javascript', body: 'fresh' }));
  await Promise.all(ev.waited);
  assert.strictEqual((await cache.match('./js/app.js')).body, 'fresh');
});

test('HTML, partial and redirected responses are never stored under an asset URL', async () => {
  for (const response of [
    fakeResponse({ type: 'text/html' }),
    fakeResponse({ status: 206, type: 'text/javascript' }),
    fakeResponse({ type: 'text/javascript', redirected: true })
  ]) {
    const sw = loadSw({ fetchImpl: async () => response });
    const ev = sw.event({ request: sw.request('./js/app.js') });
    sw.handlers.fetch(ev);
    await ev.response;
    await Promise.all(ev.waited);
    const cache = await sw.caches.open('couple-pwa-v222');
    assert.strictEqual(cache.map.size, 0);
  }
});

test('runtime trim bounds query-string variants but never evicts the shell', async () => {
  const sw = loadSw({ fetchImpl: async () => fakeResponse({ type: 'text/javascript' }) });
  const cache = await sw.caches.open('couple-pwa-v222');
  for (const asset of shellAssets()) await cache.put(asset, fakeResponse({ type: typeFor(asset) }));
  for (let i = 0; i < 60; i++) await cache.put(`./?share=${i}`, fakeResponse());
  const ev = sw.event({ request: sw.request('./js/extra.js') });
  sw.handlers.fetch(ev);
  await ev.response;
  await Promise.all(ev.waited);
  assert.ok(cache.map.size <= 90, `cache bounded, got ${cache.map.size}`);
  for (const asset of shellAssets()) {
    assert.ok(await cache.match(asset), `shell asset ${asset} survived trim`);
  }
});

test('notification tap only reuses an in-scope window and clamps escaping targets', async () => {
  const sw = loadSw();
  sw.self.clients.matchAll = async () => [{
    url: 'https://example.com/other-app/', focus: async () => {}, postMessage() { throw new Error('wrong app'); }
  }];
  const ev = sw.event({ notification: { close() {}, data: { url: '../other-app/?x=1' } } });
  sw.handlers.notificationclick(ev);
  await Promise.all(ev.waited);
  assert.deepStrictEqual(sw.calls.openWindow, [SCOPE]);
});

// ---------- offline queue ----------

function loadQueue() {
  const events = [];
  class FakeCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const window = { dispatchEvent: e => { events.push(e); return true; } };
  const context = vm.createContext({
    window, navigator: { onLine: true }, CustomEvent: FakeCustomEvent, console, Date
  });
  vm.runInContext(read('js/offline-queue.js'), context);
  const map = new Map();
  const store = {
    map,
    all: async () => [...map.values()].map(v => ({ ...v })),
    put: async e => { map.set(e.key, { ...e }); },
    remove: async k => { map.delete(k); }
  };
  return { queue: window.OfflineQueue.create(store), OfflineQueue: window.OfflineQueue, store, events };
}
const add = (id, extra = {}) => ({ kind: 'shopping', op: 'add', id, owner: 'me', data: { id, name: id }, ...extra });

test('retryable failures (5xx, 429, expired session) keep the queue; refusals drop one', async () => {
  const { queue, OfflineQueue } = loadQueue();
  assert.ok(OfflineQueue.isNetworkError(Object.assign(new Error('x'), { status: 503 })));
  assert.ok(OfflineQueue.isNetworkError(new Error('net::ERR_INTERNET_DISCONNECTED')));
  assert.ok(!OfflineQueue.isNetworkError(new Error('JWT expired')));
  assert.ok(OfflineQueue.isRetryableError(new Error('JWT expired')));

  await queue.add(add('a'));
  await queue.add(add('b'));
  const deferred = await queue.flush('me', async () => {
    throw Object.assign(new Error('Service Unavailable'), { status: 503 });
  });
  assert.deepStrictEqual(plain([deferred.sent, deferred.remaining, deferred.deferred]), [0, 2, true]);
  assert.strictEqual((await queue.list('me'))[0].attempts, 1);

  const sent = [];
  const done = await queue.flush('me', async e => {
    if (e.id === 'a') throw new Error('not allowed');
    sent.push(e.id);
  });
  assert.deepStrictEqual(sent, ['b']);
  assert.strictEqual(done.failed.length, 1);
  assert.strictEqual(done.remaining, 0);
});

test('flush is single-flight per owner, not across owners', async () => {
  const { queue } = loadQueue();
  await queue.add(add('a'));
  await queue.add({ ...add('z'), owner: 'other' });
  let release;
  const blocked = queue.flush('me', () => new Promise(resolve => { release = resolve; }));
  await tick();
  const other = await queue.flush('other', async () => {});
  assert.strictEqual(other.sent, 1);
  release();
  assert.strictEqual((await blocked).sent, 1);
});

test('re-adding the same record while it is sending is not lost', async () => {
  const { queue } = loadQueue();
  await queue.add(add('a'));
  const sent = [];
  await queue.flush('me', async e => {
    sent.push(e.data.name);
    if (sent.length === 1) await queue.add(add('a', { data: { id: 'a', name: 'edited' } }));
  });
  assert.deepStrictEqual(sent, ['a', 'edited']);
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('delete during send is queued behind the add; delete while offline collapses', async () => {
  const { queue } = loadQueue();
  await queue.add(add('a'));
  const sent = [];
  await queue.flush('me', async e => {
    sent.push(e.op);
    if (e.op === 'add') await queue.add({ kind: 'shopping', op: 'delete', id: 'a', owner: 'me' });
  });
  assert.deepStrictEqual(sent, ['add', 'delete']);

  await queue.add(add('b'));
  await queue.add({ kind: 'shopping', op: 'delete', id: 'b', owner: 'me' });
  assert.strictEqual((await queue.list('me')).length, 0);
});

test('new writes sort after persisted future-dated entries (clock moved backwards)', async () => {
  const { queue, store } = loadQueue();
  const future = Date.now() + 1e9;
  store.map.set('me|shopping:add:old', { ...add('old'), key: 'me|shopping:add:old', seq: future, rev: future });
  await queue.add(add('new'));
  assert.deepStrictEqual(plain((await queue.list('me')).map(e => e.id)), ['old', 'new']);
});

test('queue announces sync:pending counts and reports status', async () => {
  const { queue, events } = loadQueue();
  await queue.add(add('a'));
  await queue.flush('me', async () => {});
  assert.deepStrictEqual(events.map(e => [e.type, e.detail.count, e.detail.owner]),
    [['sync:pending', 1, 'me'], ['sync:pending', 0, 'me']]);
  assert.deepStrictEqual(plain(await queue.status('me')), { count: 0, syncing: false });
});

test('overlay tolerates a corrupt entry without data', async () => {
  const { queue, store } = loadQueue();
  store.map.set('k', { kind: 'shopping', op: 'toggle', id: 'a', owner: 'me', key: 'k', seq: 1 });
  const rows = await queue.overlay('me', 'shopping', [{ id: 'a', checked: true }]);
  assert.strictEqual(rows[0].pending, true);
});

test('add rejects entries that could never be replayed safely', async () => {
  const { queue } = loadQueue();
  await assert.rejects(queue.add({ kind: 'shopping', op: 'add', owner: 'me' }), /needs kind, op, id and owner/);
});
