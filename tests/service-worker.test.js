'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('a failed cache write is handled without replacing a successful network response', async () => {
  const listeners = {};
  const cache = {
    addAll: async () => {},
    put: async () => { throw new Error('QuotaExceededError'); }
  };
  const self = {
    location: { origin: 'https://roster.example' },
    registration: { scope: 'https://roster.example/app/' },
    addEventListener: (name, callback) => { listeners[name] = callback; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [], openWindow: async () => null }
  };
  const caches = {
    open: async () => cache,
    match: async () => null,
    keys: async () => [],
    delete: async () => true
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  const context = vm.createContext({ self, caches, URL, Request, Response, fetch: async () => new Response('fresh response') });
  vm.runInContext(source, context);

  let lifetime;
  let responsePromise;
  const event = {
    request: new Request('https://roster.example/app/js/app.js'),
    waitUntil: promise => { lifetime = promise; },
    respondWith: promise => { responsePromise = promise; }
  };
  listeners.fetch(event);

  await lifetime;
  const response = await responsePromise;
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'fresh response');
});
