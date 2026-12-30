/* Pixel Farm Simulator offline shell.
   Strategy: pages load fresh from the network when possible (with a short
   timeout) and fall back to the cached copy offline; built assets are
   cache-first because their file names already change every release.
   Save data is never touched here - it lives in IndexedDB, which the
   service worker cannot see.

   Bump CACHE on any change to how the game looks: the activate step deletes
   every older cache, so a stale shell can never keep serving old artwork. */
const CACHE = 'pixel-farm-v4';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(['./', './manifest.webmanifest', './icons/icon.svg']))
      // No skipWaiting here: a fresh version waits until the player taps
      // "Reload to update" in Settings, so nobody is surprised mid-game.
      // (On a first visit there is no old worker, so this one activates.)
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isPage = request.mode === 'navigate';
  const isAsset = /\.(js|css|svg|png|jpg|jpeg|webp|woff2?|webmanifest)$/i.test(url.pathname);

  if (isPage) {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('offline')), 4000));
    event.respondWith(
      Promise.race([fetch(request), timeout])
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('./', copy));
          return response;
        })
        .catch(() => caches.match('./', { ignoreSearch: true }))
    );
    return;
  }

  if (isAsset) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          })
      )
    );
  }
});
