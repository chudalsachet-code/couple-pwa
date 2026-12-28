// Our Roster service worker.
// - Precaches the app shell so the app opens offline.
// - Network-first for same-origin files (fresh when online, cached when offline or very slow).
// - Never caches or intercepts cross-origin requests (Supabase, weather) so private data and
//   location-bearing URLs are not stored in the cache.
// - Shows Web Push reminders and routes household chat taps into the floating Household conversation.
const CACHE_NAME = 'couple-pwa-v216';
const APP_SHELL = [
  './', './index.html',
  './styles.css', './pay.css', './ai.css', './ui-refresh.css', './theme.css', './ios.css', './mobile.css', './sunlit.css', './themes.css', './desktop.css', './redesign.css',
  './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './js/vendor/supabase-js-2.95.0.js',
  './js/boot.js', './js/config.js', './js/ui.js', './js/icons.js', './js/region.js', './js/offline-queue.js',
  './js/db.js',
  './js/household-admin.js',
  './js/ics.js', './js/weather.js', './js/roster.js', './js/home.js',
  './js/pay-utils.js', './js/pay.js', './js/ai-guard.js', './js/ai-actions.js', './js/ai.js', './js/shopping.js',
  './js/settle.js', './js/money.js', './js/expenses.js', './js/history.js', './js/reminders.js', './js/push.js', './js/widget.js', './js/account.js', './js/admin.js', './js/share-route.js', './js/transfers.js', './js/food.js', './js/holiday.js', './js/life.js', './js/app.js', './js/redesign.js', './js/premium.js'
];

// Everything the shell needs to boot. Derived from APP_SHELL so a newly added
// script/style cannot silently become optional. Icons stay best-effort: a
// missing icon must not block an update, a missing script must.
const CORE_SHELL = APP_SHELL.filter((asset) => /\.(?:html|css|js)$/i.test(asset) || asset === './manifest.json');
const RUNTIME_CACHE_LIMIT = 90;
const CACHEABLE = /\.(?:html|css|js|json|svg|png|ico|woff2?)$/i;

// A host with an SPA fallback can answer a missing .js/.css with 200 + HTML.
// Caching that under the asset URL poisons the shell until the next version,
// so HTML is only ever stored for documents, never for subresources.
function isStorableResponse(request, url, response) {
  if (!response || response.status !== 200 || response.redirected) return false;
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (request.mode === 'navigate' || /\.html?$/i.test(url.pathname) || url.pathname.endsWith('/')) {
    return !type || type.includes('text/html');
  }
  if (!CACHEABLE.test(url.pathname)) return false;
  return !type.includes('text/html');
}

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  // Best-effort per asset: one missing optional file must not block the whole
  // install (the old all-or-nothing precache could). Core assets are verified after.
  await Promise.all(APP_SHELL.map(async (asset) => {
    try {
      const response = await fetch(asset, { cache: 'reload' });
      const url = new URL(asset, self.registration.scope);
      if (isStorableResponse({ mode: asset === './' || asset.endsWith('.html') ? 'navigate' : 'same-origin' }, url, response)) {
        await cache.put(asset, response);
      }
    } catch (_) { /* offline/optional asset: keep installing */ }
  }));
  const core = await Promise.all(CORE_SHELL.map((asset) => cache.match(asset)));
  return core.every(Boolean);
}

self.addEventListener('install', (event) => {
  // Do NOT skipWaiting here. Auto-activating during install races the app's
  // "Update now" banner: the worker activates before the user taps, so at tap
  // time registration.waiting is null and controllerchange has already fired,
  // leaving the button stuck on "Updating…" forever. The new worker waits
  // until the user taps Update (SKIP_WAITING below). First-ever install has
  // no previous worker, so it still activates immediately.
  // If the core shell did not precache (flaky connection, missing file), fail
  // the install instead: this worker becomes redundant, the previous worker
  // keeps serving its known-good shell, and the browser retries the update
  // check later. Activating anyway would delete the old cache on activate
  // and could leave the app unable to open offline.
  event.waitUntil(precacheShell().then((coreReady) => {
    if (!coreReady) throw new Error('App shell precache incomplete; keeping previous service worker.');
  }));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys().catch(() => []);
    // A failed deletion must not stop clients.claim(): a stale cache left
    // behind is only a last-resort fallback (see matchCached), while an
    // unclaimed worker leaves open tabs controlled by the old version.
    await Promise.allSettled(
      keys.filter((key) => key.startsWith('couple-pwa-') && key !== CACHE_NAME).map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

// Shell entries are protected from trimming by exact URL, not pathname:
// navigation/share URLs (/?tab=…, /?share=…) and cache-busted asset URLs
// (app.js?v=…) share a pathname with the shell and would otherwise pile up
// past the limit forever.
const SHELL_URLS = new Set(APP_SHELL.map((asset) => new URL(asset, self.registration.scope).href));

let trimChain = Promise.resolve();
function trimRuntimeCache(cache) {
  // Serialized: parallel fetches each trimming against a stale key list
  // could delete entries another trim just decided to keep.
  trimChain = trimChain.then(async () => {
    const keys = await cache.keys();
    let excess = keys.length - RUNTIME_CACHE_LIMIT;
    if (excess <= 0) return;
    for (const request of keys) { // oldest first
      if (excess <= 0) break;
      if (SHELL_URLS.has(request.url)) continue;
      if (await cache.delete(request)) excess -= 1;
    }
  }).catch(() => {});
  return trimChain;
}

function fetchWithTimeout(request, ms) {
  let timer;
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('network timeout')), ms); })
  ]).finally(() => clearTimeout(timer));
}

// Prefer this version's cache so an update never mixes old and new files;
// fall back to any older cache only when this one has no copy (e.g. storage
// was partially evicted between install and activate).
async function matchCached(request, options) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(request, options);
    if (hit) return hit;
  } catch (_) { /* fall through to the global match */ }
  return caches.match(request, options).catch(() => undefined);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return; // partial content is not cacheable; leave it to the browser
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // leave all cross-origin traffic alone

  const isNavigation = request.mode === 'navigate';
  const cacheable = isNavigation || CACHEABLE.test(url.pathname);

  // Start the network request once. The cache write hangs off the same
  // promise and is registered with waitUntil up front, so the browser cannot
  // kill the worker between responding and storing (the old fire-and-forget
  // put could silently lose the update) — including when we answer from
  // cache on a slow network and the fresh copy arrives afterwards.
  const network = isNavigation ? fetchWithTimeout(request, 3500) : fetch(request);
  if (cacheable) {
    // Clone in the first .then on the network promise, before respondWith
    // can hand the original to the page and disturb its body.
    const copy = network.then((response) => (isStorableResponse(request, url, response) ? response.clone() : null));
    event.waitUntil(copy.then(async (stored) => {
      if (!stored) return;
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, stored);
      await trimRuntimeCache(cache);
    }).catch(() => {}));
  }

  event.respondWith((async () => {
    try {
      if (!cacheable) return await network;
      // Slow/captive networks: if the network has not answered in time and
      // we hold a cached copy, serve that instead of hanging. The network
      // request keeps running and refreshes the cache via waitUntil above.
      // With no cached copy, a subresource keeps waiting for the network
      // rather than failing a load that would have succeeded a moment
      // later; a navigation is already bounded by fetchWithTimeout above,
      // and its shell is precached, so the cached copy is the normal path.
      const SLOW = Symbol('slow');
      let timer;
      const winner = await Promise.race([
        network,
        new Promise((resolve) => { timer = setTimeout(() => resolve(SLOW), 3500); })
      ]).finally(() => clearTimeout(timer));
      if (winner !== SLOW) return winner;
      const cached = await matchCached(request, { ignoreSearch: true })
        || (isNavigation ? await matchCached('./index.html') : undefined);
      return cached || await network;
    } catch (_) {
      const cached = await matchCached(request, { ignoreSearch: true });
      if (cached) return cached;
      if (isNavigation) return (await matchCached('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});

// Resolve a notification target inside this app's scope. The server may send "/?tab=reminders";
// on a GitHub Pages project site "/" is the wrong site root, so treat leading "/" as scope-relative.
function resolveTarget(raw) {
  const value = String(raw || './');
  const relative = value.startsWith('/') ? `.${value}` : value;
  try {
    const target = new URL(relative, self.registration.scope);
    // Same-origin is not enough: "../" or an absolute path could point at a
    // different app sharing this origin. Only targets inside our scope pass.
    if (target.origin !== self.location.origin || !target.href.startsWith(self.registration.scope)) {
      return self.registration.scope;
    }
    return target.href;
  } catch (_) {
    return self.registration.scope;
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (_) { payload = { body: (event.data && event.data.text && event.data.text()) || 'You have a reminder.' }; }
  if (!payload || typeof payload !== 'object') payload = {};
  event.waitUntil(self.registration.showNotification(String(payload.title || 'Our Roster reminder').slice(0, 120), {
    body: String(payload.body || 'You have a reminder.').slice(0, 500),
    tag: String(payload.tag || (payload.reminderId ? `reminder-${payload.reminderId}` : 'couple-pwa-reminder')),
    data: { ...payload, url: payload.url || './' },
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png'
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = resolveTarget(data.url);
  event.waitUntil((async () => {
    const message = {
      type: 'COUPLE_PWA_OPEN_HOUSEHOLD_CHAT',
      payload: {
        targetTab: data.targetTab || (data.notificationType === 'household_chat' ? 'household' : null),
        notificationType: data.notificationType || null,
        messageId: data.messageId || null,
        threadId: data.threadId || null,
        url: target
      }
    };
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => {
      // Only reuse a window inside this app's scope, not another app that
      // happens to share the origin (e.g. another GitHub Pages project).
      try { return client.url.startsWith(self.registration.scope); } catch (_) { return false; }
    });
    if (existing) {
      try { await existing.focus(); } catch (_) { /* still deliver the message below */ }
      existing.postMessage(message);
      return;
    }
    if (self.clients.openWindow) {
      const opened = await self.clients.openWindow(target);
      // The URL query is the durable cold-start fallback; postMessage handles already-mounted apps.
      if (opened) opened.postMessage(message);
    }
  })());
});
