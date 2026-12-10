// Offline support for the web version. Network first, so a new deploy is picked up on the
// next load; the cache is only the fallback when there is no connection.
const CACHE = 'istiqamah-shell-v6';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'daily.js', 'countries.js', 'dhikr-popup.html', 'dhikr-popup.js', 'borders.json', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'logo.svg', 'banks/ziraat.jpg', 'banks/albaraka.svg', 'banks/kuveyt.png', 'banks/papara.png', 'manifest.json', 'icon-192.png', 'icon-512.png'];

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
    fetch(request)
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
