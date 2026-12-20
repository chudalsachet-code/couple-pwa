const CACHE_NAME = 'couple-pwa-v20';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './pay.css',
  './ai.css',
  './manifest.json',
  './icon.svg',
  './js/config.js',
  './js/db.js',
  './js/roster.js',
  './js/pay.js',
  './js/ai.js',
  './js/shopping.js',
  './js/history.js',
  './js/push.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('supabase.co') ||
    url.includes('unpkg.com') ||
    url.includes('generativelanguage.googleapis.com')
  ) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// A push event can wake the service worker even when the PWA is closed.
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data?.text?.() || 'You have a reminder.' };
  }

  const title = payload.title || 'Couple PWA reminder';
  const options = {
    body: payload.body || 'You have a reminder.',
    tag: payload.tag || (payload.reminderId ? `reminder-${payload.reminderId}` : 'couple-pwa-reminder'),
    renotify: false,
    data: { url: payload.url || './', reminderId: payload.reminderId || null },
    icon: './icon.svg',
    badge: './icon.svg'
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
