const APP_VERSION = "2026.12.31.08";
const CACHE_NAME = `kbtech-app-shell-${APP_VERSION}`;
const APP_SHELL = [
  "/",
  "/app",
  "/community",
  "/download",
  "/manifest.webmanifest",
  "/kbtech-icon-192.png",
  "/kbtech-icon-512.png",
  "/kbtech-badge-96.png",
  "/kbtech-notif-icon-192.png",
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

async function displayAppNotification(payload = {}) {
  const title = String(payload.title || "KBTech");
  const url = String(payload.url || "/app?mode=app");
  const type = String(payload.type || "general");
  const defaultActions = [
    {
      action: "open",
      title:
        type === "app-update"
          ? "Update Now ✅"
          : type === "new-product" || type === "product-restock"
            ? "Buy Now ✅"
            : "Open",
    },
    { action: "dismiss", title: type === "app-update" ? "Later" : "Dismiss" },
  ];
  const options = {
    body: String(payload.body || "Open KBTech to view your latest update."),
    icon: payload.icon || "/kbtech-notif-icon-192.png",
    badge: payload.badge || "/kbtech-badge-96.png",
    ...(payload.image ? { image: payload.image } : {}),
    tag: payload.tag || `kbtech-${type}`,
    renotify: Boolean(payload.renotify),
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: [120, 60, 120],
    data: { url, type, version: payload.version || APP_VERSION },
    actions:
      Array.isArray(payload.actions) && payload.actions.length
        ? payload.actions
        : defaultActions,
  };
  try {
    await self.registration.showNotification(title, options);
  } catch {
    // Ignore notification errors if permission was revoked
  }
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data?.type === "GET_VERSION" && event.ports?.[0]) {
    event.ports[0].postMessage({ version: APP_VERSION });
  }
  if (event.data?.type === "SHOW_NOTIFICATION" && event.data?.payload) {
    event.waitUntil(displayAppNotification(event.data.payload));
  }
});

// Ready for Web Push server notifications (order alerts, app updates, promos)
self.addEventListener("push", (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: "KBTech", body: event.data.text() };
    }
  }
  event.waitUntil(displayAppNotification(payload));
});

// Handle tapping a notification on Android / Desktop
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") {
    return;
  }
  const data = event.notification.data || {};
  const targetUrl = String(data.url || "/app?mode=app");
  const notifType = String(data.type || "general");
  const isUpdateAction = notifType === "app-update" || event.action === "update";

  if (isUpdateAction && self.registration.waiting) {
    try {
      self.registration.waiting.postMessage({ type: "SKIP_WAITING" });
    } catch {
      // Fallback handled by client message below
    }
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if (isUpdateAction) {
              client.postMessage({ type: "KBTECH_APPLY_UPDATE" });
            } else if (targetUrl) {
              client.postMessage({ type: "KBTECH_NAVIGATE", url: targetUrl });
            }
            return;
          }
        }
        if (self.clients.openWindow) {
          const openTarget = isUpdateAction ? "/app?mode=app&update=1" : targetUrl;
          return self.clients.openWindow(openTarget);
        }
      }),
  );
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
