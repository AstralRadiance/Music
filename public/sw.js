const VAULT_CACHE = 'astral-starlight-vault-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Serve pinned Offline Starlight Vault audio & cover files immediately from device Cache Storage
  event.respondWith(
    caches.open(VAULT_CACHE).then(async (cache) => {
      const cached = await cache.match(req.url);
      if (cached) {
        return cached;
      }
      return fetch(req);
    })
  );
});
