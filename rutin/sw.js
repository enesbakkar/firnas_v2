// Offline support for the web version. Network first, so a new deploy is picked up on the
// next load; the cache is only the fallback when there is no connection.
const CACHE = 'istiqamah-shell-v11';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'js/core.js', 'js/i18n.js', 'js/helpers.js', 'js/reminders.js', 'js/modules.js', 'js/data.js', 'js/mushaf.js', 'js/tesbit.js', 'js/azkar-data.js', 'js/azkar.js', 'js/mosques.js', 'js/edu.js', 'js/sync.js', 'daily.js', 'countries.js', 'dhikr-popup.html', 'dhikr-popup.js', 'borders.json', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'logo.svg', 'banks/ziraat.jpg', 'banks/albaraka.svg', 'banks/kuveyt.png', 'banks/papara.png', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    // no-cache: GitHub Pages lets browsers keep pages 10 minutes; revalidate so a deploy shows at once
    // (a page request is refetched by its URL: some browsers refuse options on a navigation request)
    fetch(request.mode === 'navigate' ? request.url : request, { cache: 'no-cache' })
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then(hit => hit || caches.match('index.html')))
  );
});
