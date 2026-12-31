import * as webpush from "web-push";

let configuredKeyPair = "";

function formatINR(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n);
  } catch {
    return `₹${n}`;
  }
}

export function getVapidConfig() {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = String(process.env.VAPID_SUBJECT || "mailto:info@kananbiotech.com").trim();
  return { publicKey, privateKey, subject };
}

export function isPushConfigured() {
  const { publicKey, privateKey } = getVapidConfig();
  return Boolean(publicKey && privateKey);
}

export function getPublicVapidKey() {
  return getVapidConfig().publicKey;
}

function ensureVapidConfigured() {
  const { publicKey, privateKey, subject } = getVapidConfig();
  if (!publicKey || !privateKey) return false;
  const signature = `${subject}|${publicKey}|${privateKey}`;
  if (configuredKeyPair !== signature) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configuredKeyPair = signature;
  }
  return true;
}

export function isValidPushSubscription(sub) {
  if (!sub || typeof sub !== "object") return false;
  const endpoint = typeof sub.endpoint === "string" ? sub.endpoint.trim() : "";
  const p256dh = typeof sub.keys?.p256dh === "string" ? sub.keys.p256dh.trim() : "";
  const auth = typeof sub.keys?.auth === "string" ? sub.keys.auth.trim() : "";
  return Boolean(
    endpoint &&
      /^https:\/\//i.test(endpoint) &&
      endpoint.length <= 2048 &&
      p256dh &&
      auth,
  );
}

export async function savePushSubscription(db, { subscription, userId = null, userAgent = "", platform = "" }) {
  if (!isValidPushSubscription(subscription)) {
    throw new Error("Invalid push subscription object.");
  }
  const endpoint = subscription.endpoint.trim();
  const now = new Date();
  const doc = {
    _id: endpoint,
    endpoint,
    keys: {
      p256dh: subscription.keys.p256dh.trim(),
      auth: subscription.keys.auth.trim(),
    },
    user_id: userId ? String(userId) : null,
    user_agent: String(userAgent || "").slice(0, 300),
    platform: String(platform || "").slice(0, 60),
    updated_at: now,
  };
  await db.collection("push_subscriptions").updateOne(
    { _id: endpoint },
    { $set: doc, $setOnInsert: { created_at: now } },
    { upsert: true },
  );
  return doc;
}

export async function removePushSubscription(db, endpoint) {
  const clean = String(endpoint || "").trim();
  if (!clean) return false;
  const res = await db.collection("push_subscriptions").deleteOne({ _id: clean });
  return res.deletedCount > 0;
}

export function buildNewProductPushPayload(listing, { forGuest = false } = {}) {
  const id = String(listing?._id || listing?.id || "");
  const fishName = String(listing?.fish_name || listing?.title || "Fresh Fish").trim();
  const category = String(listing?.category || "Fresh Fish").trim();
  const unit = String(listing?.unit || "kg").trim();
  const priceText = Number(listing?.price) > 0 ? `${formatINR(listing.price)}/${unit}` : "";
  const qtyText = Number(listing?.quantity) > 0 ? `${listing.quantity} ${unit} available` : "";

  const parts = [];
  if (priceText) parts.push(`at ${priceText}`);
  if (qtyText) parts.push(`(${qtyText})`);

  if (forGuest) {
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

  const rawImg = typeof listing?.image_url === "string" ? listing.image_url.trim() : "";
  const safeImage = /^https?:\/\//i.test(rawImg) ? rawImg : "";

  return {
    title: `New ${fishName}${priceText ? ` · ${priceText}` : ""} 🐟`,
    body: `${category} ${parts.join(" ")}. Fresh stock ready to order.`.replace(/\s+/g, " ").trim(),
    tag: `kbtech-new-product-${id || Date.now()}`,
    url: id ? `/app?mode=app&product=${encodeURIComponent(id)}` : "/app?mode=app",
    type: "new-product",
    icon: "/kbtech-notif-icon-192.png",
    badge: "/kbtech-badge-96.png",
    ...(safeImage ? { image: safeImage } : {}),
    renotify: true,
    actions: [
      { action: "open", title: "Buy Now ✅" },
      { action: "dismiss", title: "Dismiss" },
    ],
  };
}

export async function sendPushToSubscriptions(db, subscriptions, payload) {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0, removed: 0, skipped: "not_configured" };
  }
  if (!Array.isArray(subscriptions) || subscriptions.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const body = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  const expiredEndpoints = [];

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        body,
        {
          TTL: 60 * 60 * 24, // Keep message for up to 24h if phone is offline
          urgency: payload.requireInteraction ? "high" : "normal",
        },
      ),
    ),
  );

  results.forEach((result, idx) => {
    if (result.status === "fulfilled") {
      sent += 1;
    } else {
      failed += 1;
      const statusCode = result.reason?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        expiredEndpoints.push(subscriptions[idx].endpoint);
      }
    }
  });

  if (expiredEndpoints.length > 0 && db) {
    try {
      await db.collection("push_subscriptions").deleteMany({
        _id: { $in: expiredEndpoints },
      });
    } catch {
      // Non-fatal cleanup
    }
  }

  return { sent, failed, removed: expiredEndpoints.length };
}

/**
 * Broadcasts a newly posted fish listing to ALL subscribed Android/iOS/Web devices
 * (excluding the seller's own devices). Respects guest privacy redaction.
 */
export async function broadcastNewProductPush(db, listing) {
  if (!ensureVapidConfigured() || !db || !listing) {
    return { sent: 0, failed: 0, skipped: !isPushConfigured() ? "not_configured" : "missing_data" };
  }
  try {
    const sellerId = String(listing.seller_id || "");
    const query = sellerId ? { user_id: { $ne: sellerId } } : {};
    const subs = await db.collection("push_subscriptions").find(query).limit(500).toArray();
    if (!subs.length) return { sent: 0, failed: 0, removed: 0 };

    const memberSubs = subs.filter((s) => Boolean(s.user_id));
    const guestSubs = subs.filter((s) => !s.user_id);

    const [memberRes, guestRes] = await Promise.all([
      sendPushToSubscriptions(db, memberSubs, buildNewProductPushPayload(listing, { forGuest: false })),
      sendPushToSubscriptions(db, guestSubs, buildNewProductPushPayload(listing, { forGuest: true })),
    ]);

    const result = {
      sent: (memberRes.sent || 0) + (guestRes.sent || 0),
      failed: (memberRes.failed || 0) + (guestRes.failed || 0),
      removed: (memberRes.removed || 0) + (guestRes.removed || 0),
      recipients: subs.length,
    };
    console.log(
      `[WebPush] New product "${listing.fish_name || "fish"}" broadcast:`,
      JSON.stringify(result),
    );
    return result;
  } catch (err) {
    console.warn("[WebPush] broadcastNewProductPush failed:", err?.message || err);
    return { sent: 0, failed: 0, error: String(err?.message || err) };
  }
}

export function buildRestockPushPayload(listing, { forGuest = false } = {}) {
  const id = String(listing?._id || listing?.id || "");
  const fishName = String(listing?.fish_name || listing?.title || "Fresh Fish").trim();
  const unit = String(listing?.unit || "kg").trim();
  const priceText = Number(listing?.price) > 0 ? `${formatINR(listing.price)}/${unit}` : "";
  const qtyText = Number(listing?.quantity) > 0 ? ` (${listing.quantity} ${unit} in stock)` : "";

  const extra = [];
  if (forGuest) {
    const state = String(listing?.farm?.location?.state || "").trim();
    if (state) extra.push(`in ${state}`);
  } else {
    const farmName = String(listing?.farm?.name || "").trim();
    const loc = listing?.farm?.location || {};
    const place = [loc.city || loc.area, loc.district || loc.state].filter(Boolean)[0] || "";
    if (farmName && place) extra.push(`from ${farmName}, ${place}`);
    else if (farmName) extra.push(`from ${farmName}`);
    else if (place) extra.push(`in ${place}`);
  }

  const rawImg = typeof listing?.image_url === "string" ? listing.image_url.trim() : "";
  const safeImage = /^https?:\/\//i.test(rawImg) ? rawImg : "";
  const restockStamp = listing?.restocked_at
    ? new Date(listing.restocked_at).getTime()
    : Date.now();

  return {
    title: `Back in Stock · ${fishName}${priceText ? ` · ${priceText}` : ""} 🐟`,
    body: `${fishName} is available again${qtyText}${extra.length ? ` ${extra.join(" ")}` : ""}. Order before it sells out!`
      .replace(/\s+/g, " ")
      .trim(),
    tag: `kbtech-restock-${id || "item"}-${restockStamp}`,
    url: id ? `/app?mode=app&product=${encodeURIComponent(id)}` : "/app?mode=app",
    type: "product-restock",
    icon: "/kbtech-notif-icon-192.png",
    badge: "/kbtech-badge-96.png",
    ...(safeImage ? { image: safeImage } : {}),
    requireInteraction: true,
    renotify: true,
    actions: [
      { action: "open", title: "Buy Now ✅" },
      { action: "dismiss", title: "Dismiss" },
    ],
  };
}

/**
 * Broadcasts a "Back in Stock" push notification when a seller changes a
 * Sold Out / zero-stock listing back to Available (or Limited Stock).
 * Notifies ALL subscribed Android/iOS/Web devices (excluding the seller).
 */
export async function broadcastProductRestockedPush(db, listing) {
  if (!ensureVapidConfigured() || !db || !listing) {
    return { sent: 0, failed: 0, skipped: !isPushConfigured() ? "not_configured" : "missing_data" };
  }
  try {
    const sellerId = String(listing.seller_id || "");
    const query = sellerId ? { user_id: { $ne: sellerId } } : {};
    const subs = await db.collection("push_subscriptions").find(query).limit(500).toArray();
    if (!subs.length) return { sent: 0, failed: 0, removed: 0, recipients: 0 };

    const memberSubs = subs.filter((s) => Boolean(s.user_id));
    const guestSubs = subs.filter((s) => !s.user_id);

    const [memberRes, guestRes] = await Promise.all([
      sendPushToSubscriptions(
        db,
        memberSubs,
        buildRestockPushPayload(listing, { forGuest: false }),
      ),
      sendPushToSubscriptions(
        db,
        guestSubs,
        buildRestockPushPayload(listing, { forGuest: true }),
      ),
    ]);

    const result = {
      sent: (memberRes.sent || 0) + (guestRes.sent || 0),
      failed: (memberRes.failed || 0) + (guestRes.failed || 0),
      removed: (memberRes.removed || 0) + (guestRes.removed || 0),
      recipients: subs.length,
    };
    console.log(
      `[WebPush] Restock "${listing.fish_name || "fish"}" broadcast:`,
      JSON.stringify(result),
    );
    return result;
  } catch (err) {
    console.warn("[WebPush] broadcastProductRestockedPush failed:", err?.message || err);
    return { sent: 0, failed: 0, error: String(err?.message || err) };
  }
}

export async function sendOrderPlacedPush(db, order) {
  if (!ensureVapidConfigured() || !db || !order) return { sent: 0, failed: 0 };
  try {
    const code = order.order_code || String(order.id || "").slice(-6).toUpperCase();
    const [sellerSubs, buyerSubs] = await Promise.all([
      order.seller_id
        ? db.collection("push_subscriptions").find({ user_id: String(order.seller_id) }).toArray()
        : [],
      order.buyer_id
        ? db.collection("push_subscriptions").find({ user_id: String(order.buyer_id) }).toArray()
        : [],
    ]);

    const totalText = formatINR(order.total_price);
    const [sRes, bRes] = await Promise.all([
      sendPushToSubscriptions(db, sellerSubs, {
        title: `New Order · ${code} 🎉`,
        body: `${order.buyer_name || "A buyer"} ordered ${order.quantity} ${order.unit || "kg"} ${order.fish_name || "fish"}${totalText ? ` (${totalText})` : ""}. Confirm now!`,
        tag: `kbtech-order-s-new-${order.id || code}`,
        url: "/community",
        type: "new-order",
        icon: "/kbtech-notif-icon-192.png",
        badge: "/kbtech-badge-96.png",
        requireInteraction: true,
        renotify: true,
        actions: [
          { action: "open", title: "View Order ✅" },
          { action: "dismiss", title: "Dismiss" },
        ],
      }),
      sendPushToSubscriptions(db, buyerSubs, {
        title: `Order Placed · ${code} ✅`,
        body: `${order.quantity} ${order.unit || "kg"} ${order.fish_name || "fish"} confirmed! Track live updates in My Orders.`,
        tag: `kbtech-order-placed-${order.id || code}`,
        url: "/app?mode=app&tab=orders",
        type: "order-placed",
        icon: "/kbtech-notif-icon-192.png",
        badge: "/kbtech-badge-96.png",
        renotify: true,
        actions: [
          { action: "open", title: "Track Order" },
          { action: "dismiss", title: "Dismiss" },
        ],
      }),
    ]);

    return {
      sent: (sRes.sent || 0) + (bRes.sent || 0),
      failed: (sRes.failed || 0) + (bRes.failed || 0),
    };
  } catch (err) {
    console.warn("[WebPush] sendOrderPlacedPush failed:", err?.message || err);
    return { sent: 0, failed: 0, error: String(err?.message || err) };
  }
}

export async function sendOrderUpdatePush(db, order, { actorRole = "seller", label = "Updated" } = {}) {
  if (!ensureVapidConfigured() || !db || !order) return { sent: 0, failed: 0 };
  try {
    const code = order.order_code || String(order.id || "").slice(-6).toUpperCase();
    const isBuyerCancel = actorRole === "buyer" && order.status === "cancelled";
    const targetUserId = isBuyerCancel ? order.seller_id : order.buyer_id;
    if (!targetUserId) return { sent: 0, failed: 0 };

    const subs = await db
      .collection("push_subscriptions")
      .find({ user_id: String(targetUserId) })
      .toArray();
    if (!subs.length) return { sent: 0, failed: 0 };

    const payload = isBuyerCancel
      ? {
          title: `Order Cancelled · ${code}`,
          body: `${order.buyer_name || "Buyer"} cancelled ${order.fish_name || "the order"}.`,
          tag: `kbtech-order-s-cancel-${order.id || code}`,
          url: "/community",
          type: "order-cancelled",
          icon: "/kbtech-notif-icon-192.png",
          badge: "/kbtech-badge-96.png",
          renotify: true,
          actions: [
            { action: "open", title: "View Order" },
            { action: "dismiss", title: "Dismiss" },
          ],
        }
      : {
          title: `Order ${code} · ${label}`,
          body: `${order.fish_name || "Your item"} (${order.quantity} ${order.unit || "kg"}) is now ${label}.`,
          tag: `kbtech-order-b-${order.id || code}-${order.status}`,
          url: "/app?mode=app&tab=orders",
          type: "order-update",
          icon: "/kbtech-notif-icon-192.png",
          badge: "/kbtech-badge-96.png",
          renotify: true,
          actions: [
            { action: "open", title: "Track Order" },
            { action: "dismiss", title: "Dismiss" },
          ],
        };

    return await sendPushToSubscriptions(db, subs, payload);
  } catch (err) {
    console.warn("[WebPush] sendOrderUpdatePush failed:", err?.message || err);
    return { sent: 0, failed: 0, error: String(err?.message || err) };
  }
}

export async function broadcastAppUpdatePush(db, { version = "", title = "", body = "" } = {}) {
  if (!ensureVapidConfigured() || !db) return { sent: 0, failed: 0, skipped: "not_configured" };
  try {
    const subs = await db.collection("push_subscriptions").find({}).limit(1000).toArray();
    if (!subs.length) return { sent: 0, failed: 0, removed: 0 };
    return await sendPushToSubscriptions(db, subs, {
      title: title || "New KBTech Update Ready 🚀",
      body:
        body ||
        (version
          ? `Version ${version} is ready. Update now for latest features & faster speed.`
          : "Update now to get the latest features & improvements."),
      tag: "kbtech-app-update",
      url: "/app?mode=app&update=1",
      type: "app-update",
      icon: "/kbtech-notif-icon-192.png",
      badge: "/kbtech-badge-96.png",
      requireInteraction: true,
      renotify: true,
      actions: [
        { action: "update", title: "Update Now ✅" },
        { action: "dismiss", title: "Later" },
      ],
    });
  } catch (err) {
    console.warn("[WebPush] broadcastAppUpdatePush failed:", err?.message || err);
    return { sent: 0, failed: 0, error: String(err?.message || err) };
  }
}
