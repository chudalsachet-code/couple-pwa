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
  './js/reminders.js',
  './js/shopping.js',
  './js/history.js',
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
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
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
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
