import { formatINR } from "./community.js";

const NOTIFICATION_PREF_KEY = "kbtech-app-notifications-enabled";
const ORDER_SNAPSHOT_KEY = "kbtech-order-notification-snapshot";
const PRODUCT_SNAPSHOT_KEY = "kbtech-product-notification-snapshot";
const UPDATE_NOTIFIED_KEY = "kbtech-update-notified-version";

const STATUS_LABELS = {
  pending: "Order Placed",
  confirmed: "Confirmed by Farm",
  packed: "Harvested & Packed",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  completed: "Delivered",
  cancelled: "Cancelled",
};

function readableStatus(status, deliveryType) {
  if (status === "out_for_delivery" && deliveryType === "Farm Pickup") {
    return "Ready for Pickup";
  }
  if ((status === "delivered" || status === "completed") && deliveryType === "Farm Pickup") {
    return "Picked Up";
  }
  return STATUS_LABELS[status] || "Updated";
}

export function isNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return "unsupported";
  try {
    return window.Notification.permission || "default";
  } catch {
    return "unsupported";
  }
}

export function getNotificationPreference() {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(NOTIFICATION_PREF_KEY);
    return raw !== "0";
  } catch {
    return true;
  }
}

export function setNotificationPreference(enabled) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTIFICATION_PREF_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

export function areAppNotificationsActive() {
  return getNotificationPermission() === "granted" && getNotificationPreference();
}

async function getReadyServiceWorkerRegistration() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  if (window.__kbtechSwReg?.active) return window.__kbtechSwReg;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function sendAppNotification({
  title = "KBTech",
  body = "",
  tag = "kbtech-general",
  url = "/app?mode=app",
  type = "general",
  image = "",
  requireInteraction = false,
  renotify = false,
  actions = undefined,
  force = false,
} = {}) {
  if (!force && !areAppNotificationsActive()) return false;
  if (force && getNotificationPermission() !== "granted") return false;

  const defaultActions =
    type === "app-update"
      ? [
          { action: "update", title: "Update Now ✅" },
          { action: "dismiss", title: "Later" },
        ]
      : type === "new-product"
        ? [
            { action: "open", title: "Buy Now ✅" },
            { action: "dismiss", title: "Dismiss" },
          ]
        : type === "new-order"
          ? [
              { action: "open", title: "View Order ✅" },
              { action: "dismiss", title: "Dismiss" },
            ]
          : type === "order-placed" || type === "order-update"
            ? [
                { action: "open", title: "Track Order" },
                { action: "dismiss", title: "Dismiss" },
              ]
            : [
                { action: "open", title: "Open Market" },
                { action: "dismiss", title: "Dismiss" },
              ];

  const options = {
    body: String(body || "Open KBTech to view your latest update."),
    icon: "/kbtech-notif-icon-192.png",
    badge: "/kbtech-badge-96.png",
    ...(image && /^https?:\/\//i.test(image) ? { image } : {}),
    tag: String(tag || `kbtech-${type}`),
    renotify: Boolean(renotify),
    requireInteraction: Boolean(requireInteraction),
    vibrate: [120, 60, 120],
    data: { url, type },
    actions: Array.isArray(actions) && actions.length ? actions : defaultActions,
  };

  try {
    const reg = await getReadyServiceWorkerRegistration();
    if (reg && typeof reg.showNotification === "function") {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    // Fall back to direct Notification constructor below
  }

  try {
    if (isNotificationSupported()) {
      const n = new window.Notification(title, options);
      n.onclick = () => {
        window.focus();
        if (url) window.location.assign(url);
        n.close();
      };
      return true;
    }
  } catch {
    // Ignore on platforms that require SW-only notifications (e.g. Android Chrome)
  }
  return false;
}

export async function requestAppNotificationPermission() {
  if (!isNotificationSupported()) return "unsupported";
  let permission = getNotificationPermission();
  if (permission === "default") {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = "denied";
    }
  }
  if (permission === "granted") {
    setNotificationPreference(true);
    await sendAppNotification({
      title: "You're all set! ✅",
      body: "Get instant alerts for fresh fish, orders, tracking & app updates.",
      tag: "kbtech-notifications-welcome",
      url: "/app?mode=app",
      type: "welcome",
      actions: [
        { action: "open", title: "Open Market" },
        { action: "dismiss", title: "Dismiss" },
      ],
      force: true,
    });
  }
  return permission;
}

export async function queryServiceWorkerVersion(worker) {
  if (!worker || typeof MessageChannel === "undefined") return "";
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => {
      if (settled) return;
      settled = true;
      resolve(v || "");
    };
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => finish(String(event.data?.version || ""));
      worker.postMessage({ type: "GET_VERSION" }, [channel.port2]);
      setTimeout(() => finish(""), 1000);
    } catch {
      finish("");
    }
  });
}

export async function notifyAppUpdateAvailable(version = "") {
  const versionKey = String(version || "latest").trim() || "latest";
  try {
    const already = window.localStorage.getItem(UPDATE_NOTIFIED_KEY);
    if (already === versionKey) return false;
  } catch {
    // ignore storage errors
  }

  const sent = await sendAppNotification({
    title: "New KBTech Update Ready",
    body: version
      ? `Version ${version} is ready. Update now for latest features & faster speed.`
      : "Update now to get the latest features & improvements.",
    tag: "kbtech-app-update",
    url: "/app?mode=app&update=1",
    type: "app-update",
    requireInteraction: true,
    renotify: true,
    actions: [
      { action: "update", title: "Update Now ✅" },
      { action: "dismiss", title: "Later" },
    ],
  });

  if (sent) {
    try {
      window.localStorage.setItem(UPDATE_NOTIFIED_KEY, versionKey);
    } catch {
      // ignore storage errors
    }
  }
  return sent;
}

export function clearOrderNotificationSnapshot() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ORDER_SNAPSHOT_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Compares latest buyer & seller orders against the stored snapshot.
 * Returns notification events for:
 *  - New buyer orders arriving for the seller ("when any user buy")
 *  - Order status updates for the buyer (Confirmed, Packed, Out for Delivery, Delivered, Cancelled)
 *  - Cancellations arriving for the seller
 */
export function diffAndBuildOrderNotifications({
  userId,
  buyerOrders = [],
  sellerOrders = [],
}) {
  if (!userId || typeof window === "undefined") return [];

  let stored = null;
  try {
    const raw = window.localStorage.getItem(ORDER_SNAPSHOT_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = null;
  }

  const prevMap = stored && stored.userId === String(userId) && stored.orders ? stored.orders : null;
  const nextMap = {};
  const events = [];

  for (const order of buyerOrders) {
    const id = String(order.id || order.order_code || "");
    if (!id) continue;
    const status = String(order.status || "pending");
    nextMap[`b:${id}`] = status;

    if (prevMap && prevMap[`b:${id}`] && prevMap[`b:${id}`] !== status) {
      const label = readableStatus(status, order.delivery_type);
      const code = order.order_code || id.slice(-6).toUpperCase();
      events.push({
        title: `Order ${code} · ${label}`,
        body: `${order.fish_name || "Your item"} (${order.quantity} ${order.unit || "kg"}) is now ${label}.`,
        tag: `kbtech-order-b-${id}-${status}`,
        url: "/app?mode=app&tab=orders",
        type: "order-update",
      });
    }
  }

  for (const order of sellerOrders) {
    const id = String(order.id || order.order_code || "");
    if (!id) continue;
    const status = String(order.status || "pending");
    nextMap[`s:${id}`] = status;

    if (prevMap) {
      const prevStatus = prevMap[`s:${id}`];
      const code = order.order_code || id.slice(-6).toUpperCase();
      if (!prevStatus && status === "pending") {
        events.push({
          title: `New Order · ${code}`,
          body: `${order.buyer_name || "A buyer"} ordered ${order.quantity} ${order.unit || "kg"} ${order.fish_name || "fish"} (${formatINR(order.total_price)}).`,
          tag: `kbtech-order-s-new-${id}`,
          url: "/community",
          type: "new-order",
          requireInteraction: true,
        });
      } else if (prevStatus && prevStatus !== status && status === "cancelled") {
        events.push({
          title: `Order Cancelled · ${code}`,
          body: `${order.buyer_name || "Buyer"} cancelled ${order.fish_name || "the order"}.`,
          tag: `kbtech-order-s-cancel-${id}`,
          url: "/community",
          type: "order-cancelled",
        });
      }
    }
  }

  try {
    window.localStorage.setItem(
      ORDER_SNAPSHOT_KEY,
      JSON.stringify({ userId: String(userId), orders: nextMap }),
    );
  } catch {
    // ignore storage errors
  }

  return events;
}

export function buildNewProductNotification(listing) {
  const id = String(listing?.id || "");
  const fishName = String(listing?.fish_name || "Fresh Fish").trim();
  const category = String(listing?.category || "Fresh Fish").trim();
  const unit = String(listing?.unit || "kg").trim();
  const priceText = Number(listing?.price) > 0 ? `${formatINR(listing.price)}/${unit}` : "";
  const qtyText = Number(listing?.quantity) > 0 ? `${listing.quantity} ${unit} available` : "";

  const parts = [];
  if (priceText) parts.push(`at ${priceText}`);
  if (qtyText) parts.push(`(${qtyText})`);

  if (listing?.privacy_locked) {
    const state = String(listing?.farm?.location?.state || "").trim();
    if (state) parts.push(`in ${state}`);
  } else {
    const farmName = String(listing?.farm?.name || "").trim();
    const loc = listing?.farm?.location || {};
    const place = [loc.city || loc.area, loc.district || loc.state].filter(Boolean)[0] || "";
    if (farmName && place) parts.push(`from ${farmName}, ${place}`);
    else if (farmName) parts.push(`from ${farmName}`);
    else if (place) parts.push(`in ${place}`);
  }

  const safeImage =
    typeof listing?.image_url === "string" && /^https?:\/\//i.test(listing.image_url)
      ? listing.image_url
      : "";

  return {
    title: `New ${fishName}${priceText ? ` · ${priceText}` : ""} 🐟`,
    body: `${category} ${parts.join(" ")}. Fresh stock ready to order.`.replace(/\s+/g, " ").trim(),
    tag: `kbtech-new-product-${id || Date.now()}`,
    url: id ? `/app?mode=app&product=${encodeURIComponent(id)}` : "/app?mode=app",
    type: "new-product",
    image: safeImage,
    actionLabel: "Buy Now ✅",
  };
}

export function getStoredProductSnapshot() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PRODUCT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      lastSeenAt: typeof parsed.lastSeenAt === "string" ? parsed.lastSeenAt : "",
      seenIds: Array.isArray(parsed.seenIds) ? parsed.seenIds.map(String) : [],
    };
  } catch {
    return null;
  }
}

/**
 * Compares freshly fetched listings against the stored product snapshot.
 * Initializes silently on first load; afterwards returns tailored alerts
 * for every newly posted fish product.
 */
export function diffAndBuildNewProductNotifications(listings = [], serverTime = "") {
  if (typeof window === "undefined") return [];
  const prev = getStoredProductSnapshot();
  const prevSeen = new Set(prev?.seenIds || []);
  const incomingIds = listings.map((item) => String(item?.id || "")).filter(Boolean);

  // Merge new IDs with previous (cap to 120 to keep localStorage tiny)
  const mergedSeen = [...new Set([...incomingIds, ...(prev?.seenIds || [])])].slice(0, 120);
  const nextLastSeenAt =
    serverTime ||
    listings[0]?.created_at ||
    prev?.lastSeenAt ||
    new Date().toISOString();

  try {
    window.localStorage.setItem(
      PRODUCT_SNAPSHOT_KEY,
      JSON.stringify({ lastSeenAt: nextLastSeenAt, seenIds: mergedSeen }),
    );
  } catch {
    // ignore storage errors
  }

  // First run: silently seed snapshot so existing catalog doesn't spam users.
  if (!prev) return [];

  const fresh = listings.filter((item) => item?.id && !prevSeen.has(String(item.id)));
  if (fresh.length === 0) return [];

  if (fresh.length <= 2) {
    return fresh.map(buildNewProductNotification);
  }

  const topTwo = fresh.slice(0, 2).map(buildNewProductNotification);
  const remaining = fresh.length - 2;
  return [
    ...topTwo,
    {
      title: `${remaining} more new fish product${remaining === 1 ? "" : "s"}`,
      body: "Fresh listings were just added on KBTech. Tap to browse and buy now!",
      tag: `kbtech-new-products-batch-${Date.now()}`,
      url: "/app?mode=app",
      type: "new-product",
      actionLabel: "Browse",
    },
  ];
}
