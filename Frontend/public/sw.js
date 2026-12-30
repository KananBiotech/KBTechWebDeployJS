const APP_VERSION = "2026.12.30.11";
const CACHE_NAME = `kbtech-app-shell-${APP_VERSION}`;
const APP_SHELL = [
  "/",
  "/app",
  "/community",
  "/download",
  "/manifest.webmanifest",
  "/kbtech-icon-192.png",
  "/kbtech-icon-512.png",
  "/favicon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => {
        if (!self.registration.active) {
          return self.skipWaiting();
        }
      }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data?.type === "GET_VERSION" && event.ports?.[0]) {
    event.ports[0].postMessage({ version: APP_VERSION });
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  // Never intercept Vite dev server module/HMR requests
  if (
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/src/") ||
    url.pathname.startsWith("/node_modules/") ||
    url.search.includes("v=") ||
    url.search.includes("t=")
  ) {
    return;
  }

  // Never serve stale sw.js or manifest.webmanifest from cache
  if (url.pathname === "/sw.js" || url.pathname === "/manifest.webmanifest") {
    event.respondWith(fetch(req, { cache: "no-store" }).catch(() => caches.match(req)));
    return;
  }

  // Navigation requests: network first so installed users always receive latest HTML/assets
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("/", clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("/app").then((c) => c || caches.match("/"))),
    );
    return;
  }

  // Only cache-first immutable built assets & icons; everything else network-first
  if (
    url.pathname.startsWith("/assets/") ||
    /\.(png|jpg|jpeg|svg|ico|webp|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        });
      }),
    );
  }
});
