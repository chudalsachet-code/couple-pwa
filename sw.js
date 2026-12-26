// Our Roster service worker.
// - Precaches the app shell so the app opens offline.
// - Network-first for same-origin files (fresh when online, cached when offline).
// - Never caches or intercepts cross-origin requests (Supabase, weather) so private data and
//   location-bearing URLs are not stored in the cache.
// - Shows Web Push reminders and routes household chat taps into the floating Household conversation.
const CACHE_NAME = 'couple-pwa-v85';
// GLB models (Robots 2-4) live in their own persistent cache so an app-shell
// update never forces a ~14 MB re-download. Robot 1 is inline SVG: no model.
const MODEL_CACHE = 'couple-pwa-models-v1';
const MAX_CACHED_MODELS = 2;
// The shell is only safe to activate once these core files are cached; a
// half-downloaded update must not replace the last known-good offline shell.
const CORE_SHELL = ['./index.html', './styles.css', './js/config.js', './js/db.js', './js/app.js'];
const APP_SHELL = [
  './', './index.html',
  './styles.css', './ui-refresh.css', './off-days-plans.css', './roster-refresh.css', './pay.css', './ai.css', './home.css', './theme.css', './ios.css', './expense-polish.css',
  './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './js/vendor/supabase-js-2.95.0.js',
  './js/config.js', './js/ui.js', './js/icons.js', './js/region.js', './js/offline-queue.js',
  './js/db.js', './js/suspension-guard.js',
  './js/household-admin.js',
  './js/ics.js', './js/data-import.js', './js/weather.js', './js/roster.js', './js/home.js',
  './js/pay-utils.js', './js/pay.js', './js/ai-guard.js', './js/ai-actions.js', './js/ai.js', './js/off-days-plans.js', './js/shopping.js',
  './js/settle.js', './js/expenses.js', './js/expense-enhance.js', './js/history.js', './js/reminders.js', './js/push.js', './js/widget.js', './js/account.js', './js/admin.js', './js/share-route.js', './js/app.js'
];

// Keep installation bounded: one missing or slow optional asset must not block an app update.
// Large 3D models are cached on first use by the fetch handler, not downloaded during installation.
async function precacheAsset(cache, asset) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(new Request(asset, { cache: 'reload', signal: controller.signal }));
    if (response.ok && response.type !== 'opaque') { await cache.put(asset, response); return true; }
    return false;
  } catch (_) {
    // Best effort: the network-first fetch handler can cache this asset when it is next requested.
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

// Keep at most MAX_CACHED_MODELS models; evict the oldest entries first.
async function trimModelCache(cache) {
  try {
    const keys = await cache.keys();
    for (const request of keys.slice(0, Math.max(0, keys.length - MAX_CACHED_MODELS))) {
      await cache.delete(request);
    }
  } catch (_) { /* cache trimming is best effort */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.all(APP_SHELL.map(async (asset) => [asset, await precacheAsset(cache, asset)]));
    const cached = new Set(results.filter(([, ok]) => ok).map(([asset]) => asset));
    // Only take over immediately when the core shell is complete. Otherwise
    // stay waiting so the previous worker keeps serving its known-good shell;
    // the page can still force activation with the SKIP_WAITING message.
    if (CORE_SHELL.every((asset) => cached.has(asset))) await self.skipWaiting();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Delete only our old shell caches. Preserve the model cache across
      // shell updates, and never touch other apps' caches on a shared origin.
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('couple-pwa-v') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // leave all cross-origin traffic alone

  // Models: cache-first from the persistent model cache (capped), so a chosen
  // robot works offline and survives app-shell updates.
  if (/\.glb$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(MODEL_CACHE);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok) {
        const copy = response.clone();
        event.waitUntil(cache.put(request, copy).then(() => trimModelCache(cache)).catch(() => {}));
      }
      return response;
    })());
    return;
  }

  // Revalidate code and pages with the server so a deploy is never masked by the HTTP cache
  // (GitHub Pages allows 10 minutes). Unchanged files cost only a 304.
  const isAppCode = request.mode === 'navigate' || ['document', 'script', 'style', 'manifest'].includes(request.destination);
  const networkResponse = isAppCode ? fetch(request, { cache: 'no-cache' }) : fetch(request);
  // Register the cache update while the fetch event is still dispatching. Cache failures are
  // best-effort and must never become unhandled promise rejections or replace a valid response.
  // Only shell-type assets are runtime-cached, so the shell cache stays bounded.
  const cacheable = isAppCode || ['image', 'font'].includes(request.destination);
  const cacheUpdate = networkResponse
    .then((response) => {
      if (!cacheable || !response || !response.ok) return undefined;
      const copy = response.clone(); // must happen now: the page consumes the body straight away
      return caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
    })
    .catch(() => {});
  event.waitUntil(cacheUpdate);
  const fromCache = async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
    return Response.error();
  };
  if (request.mode === 'navigate' && typeof setTimeout === 'function') {
    // Slow or captive networks must not hang the launch: serve the cached
    // shell after a short wait while the network copy still updates the cache.
    event.respondWith(Promise.race([
      networkResponse.catch(fromCache),
      new Promise((resolve) => setTimeout(async () => {
        const cached = await caches.match('./index.html');
        if (cached) resolve(cached);
      }, 3500))
    ]));
    return;
  }
  event.respondWith(networkResponse.catch(fromCache));
});

// Resolve a notification target inside this app's scope. The server may send "/?tab=reminders";
// on a GitHub Pages project site "/" is the wrong site root, so treat leading "/" as scope-relative.
function resolveTarget(raw) {
  const value = String(raw || './');
  const relative = value.startsWith('/') ? `.${value}` : value;
  try {
    const target = new URL(relative, self.registration.scope);
    if (target.origin !== self.location.origin) return self.registration.scope;
    return target.href;
  } catch (_) {
    return self.registration.scope;
  }
}

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (_) { payload = { body: (event.data && event.data.text && event.data.text()) || 'You have a reminder.' }; }
  event.waitUntil(self.registration.showNotification(payload.title || 'Our Roster reminder', {
    body: payload.body || 'You have a reminder.',
    tag: payload.tag || (payload.reminderId ? `reminder-${payload.reminderId}` : 'couple-pwa-reminder'),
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
      try { return new URL(client.url).origin === self.location.origin; } catch (_) { return false; }
    });
    if (existing) {
      await existing.focus();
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
