// Our Roster service worker.
// - Precaches the app shell so the app opens offline.
// - Network-first for same-origin files (fresh when online, cached when offline).
// - Never caches or intercepts cross-origin requests (Supabase, weather) so private data and
//   location-bearing URLs are not stored in the cache.
// - Shows Web Push reminders and routes household chat taps into the floating Household conversation.
const CACHE_NAME = 'couple-pwa-v95';
const APP_SHELL = [
  './', './index.html',
  './styles.css', './ui-refresh.css', './roster-refresh.css', './pay.css', './ai.css', './home.css', './theme.css', './ios.css', './luxe.css', './mobile.css', './sunlit.css', './themes.css',
  './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './js/vendor/supabase-js-2.95.0.js',
  './js/config.js', './js/ui.js', './js/icons.js', './js/region.js', './js/offline-queue.js',
  './js/db.js',
  './js/household-admin.js',
  './js/ics.js', './js/weather.js', './js/roster.js', './js/home.js',
  './js/pay-utils.js', './js/pay.js', './js/ai-guard.js', './js/ai-actions.js', './js/ai.js', './js/shopping.js',
  './js/settle.js', './js/expenses.js', './js/history.js', './js/reminders.js', './js/push.js', './js/widget.js', './js/account.js', './js/admin.js', './js/share-route.js', './js/app.js'
];

const CORE_SHELL = ['./index.html', './styles.css', './manifest.json', './js/config.js', './js/db.js', './js/app.js'];
const RUNTIME_CACHE_LIMIT = 90;

async function precacheShell() {
  const cache = await caches.open(CACHE_NAME);
  // Best-effort per asset: one missing optional file must not block the whole
  // install (the old all-or-nothing precache could). Core assets are verified after.
  await Promise.all(APP_SHELL.map(async (asset) => {
    try {
      const response = await fetch(asset, { cache: 'reload' });
      if (response && response.ok) await cache.put(asset, response);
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
  event.waitUntil(precacheShell());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('couple-pwa-') && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const CACHEABLE = /\.(?:html|css|js|json|svg|png|ico|woff2?)$/i;

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= RUNTIME_CACHE_LIMIT) return;
  const shellPaths = new Set(APP_SHELL.map((asset) => new URL(asset, self.registration.scope).pathname));
  for (const request of keys) {
    if ((await cache.keys()).length <= RUNTIME_CACHE_LIMIT) break;
    if (!shellPaths.has(new URL(request.url).pathname)) await cache.delete(request);
  }
}

function fetchWithTimeout(request, ms) {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) => setTimeout(() => reject(new Error('network timeout')), ms))
  ]);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // leave all cross-origin traffic alone

  event.respondWith((async () => {
    try {
      // Navigations fall back to the cached shell on slow/captive networks
      // instead of hanging until the fetch eventually rejects.
      const response = request.mode === 'navigate'
        ? await fetchWithTimeout(request, 3500)
        : await fetch(request);
      if (response && response.ok && (request.mode === 'navigate' || CACHEABLE.test(url.pathname))) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(async (cache) => { await cache.put(request, copy); await trimRuntimeCache(cache); }).catch(() => {});
      }
      return response;
    } catch (_) {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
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
