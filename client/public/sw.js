// BUMP THIS ON EVERY RELEASE. The activate handler below deletes any cache whose
// name !== CACHE_NAME, so changing this string is the ONLY thing that purges stale
// precached HTML. Left frozen at v1, an offline phone kept serving the old
// index.html (and with it the old Learning Center) forever, even after a deploy.
// Durable fix would be injecting the build hash here at build time.
const CACHE_NAME = "pneuma-arch-v2";
const OFFLINE_URL = "/architecture";

// Assets to cache immediately on install
const PRECACHE_ASSETS = ["/", "/architecture", "/manifest.json"];

// Install event - cache core assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        console.log("[SW] Pre-caching core assets");
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => self.skipWaiting()),
  );
});

// Activate event - clean up old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              console.log("[SW] Deleting old cache:", cacheName);
              return caches.delete(cacheName);
            }
          }),
        );
      })
      .then(() => self.clients.claim()),
  );
});

// Fetch event - network first, fall back to cache
self.addEventListener("fetch", (event) => {
  // Skip non-GET requests
  if (event.request.method !== "GET") return;

  // Skip API calls (we want those fresh).
  // The server runs on 3001 — this said :3000, so GET /conversations was being
  // cached and the sidebar could show a stale conversation list.
  if (
    event.request.url.includes("/api/") ||
    event.request.url.includes(":3001/") ||
    event.request.url.includes("/conversations") ||
    event.request.url.includes("/momentum") ||
    event.request.url.includes("/dreams")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Cache successful responses
        if (response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        // Network failed, try cache
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // If it's a navigation request, show offline page
          if (event.request.mode === "navigate") {
            return caches.match(OFFLINE_URL);
          }
          // Nothing cached, no  navigation — respondWith still needs a Response
          return new Response("", { status: 504, statusText: "Offline" });
        });
      }),
  );
});
