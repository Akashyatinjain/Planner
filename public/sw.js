const STATIC_CACHE = "tripcraft-static-v1";
const PUBLIC_PAGE_CACHE = "tripcraft-public-pages-v2";

const PRECACHE_ASSETS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/illustrations/empty-states/empty-diary.webp",
];

const PUBLIC_CACHEABLE_PREFIXES = [
  "/",
  "/explore",
  "/destinations/",
  "/download",
  "/features",
  "/about",
  "/contact",
];

function isPublicCacheablePage(pathname) {
  if (pathname === "/") return true;
  return PUBLIC_CACHEABLE_PREFIXES.some(
    (prefix) => prefix !== "/" && (prefix.endsWith("/") ? pathname.startsWith(prefix) : pathname === prefix)
  );
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/illustrations/") ||
    pathname.startsWith("/patterns/") ||
    pathname.startsWith("/textures/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(PRECACHE_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => /^tripcraft-(?:static|public-pages)-/.test(key) &&
              key !== STATIC_CACHE && key !== PUBLIC_PAGE_CACHE)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Strictly never intercept or cache authenticated, API, or private app state endpoints
  if (url.pathname.startsWith("/api/")) return;

  // Immutable static assets: cache-first
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
          }
          return response;
        });
      })
    );
    return;
  }

  // Document navigation requests: network-first, caching only public discovery pages safely
  if (request.mode === "navigate") {
    const cacheable = !url.search && isPublicCacheablePage(url.pathname);
    event.respondWith(
      fetch(request)
        .then((response) => {
          const cacheControl = response.headers.get("Cache-Control") || "";
          const explicitlyPublic = /(?:^|,)\s*(?:public|s-maxage=\d+)/i.test(cacheControl);
          const privateResponse = /(?:^|,)\s*(?:private|no-cache|no-store)\b/i.test(cacheControl);
          if (cacheable && response.ok && !response.redirected && explicitlyPublic && !privateResponse) {
            const copy = response.clone();
            event.waitUntil(caches.open(PUBLIC_PAGE_CACHE).then((cache) => cache.put(request, copy)).catch(() => {}));
          }
          return response;
        })
        .catch(async () => {
          if (cacheable) {
            const cachedPage = await caches.match(request);
            if (cachedPage) return cachedPage;
          }
          const offlineFallback = await caches.match("/offline");
          return (
            offlineFallback ||
            new Response("TripCraft AI is offline. Reconnect to load live travel data.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        })
    );
  }
});
