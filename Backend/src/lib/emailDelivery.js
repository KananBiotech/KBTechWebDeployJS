export async function sendAppScriptEmail(payload) {
  const endpoint = (process.env.APP_SCRIPT_URL || "").trim();
  const secret = (process.env.APP_SCRIPT_SECRET || "").trim();
  if (!endpoint || !secret) {
    throw new Error("APP_SCRIPT_URL and APP_SCRIPT_SECRET must be configured on the backend.");
  }

  let body = { ...payload, secret };
  if (payload?.action === "contact") {
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim();
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL must be configured to receive contact form submissions.");
    }
    body = { ...body, admin_email: adminEmail };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Apps Script returned HTTP ${response.status}`);
    }
    const result = await response.json();
    if (!result || typeof result !== "object" || result.success !== true) {
      throw new Error("Apps Script rejected the email request.");
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends Buy/Seller order lifecycle notifications via the dedicated
 * BUY_SELLER_MAIL_URL Apps Script Web App (falls back to APP_SCRIPT_URL).
 * Never throws so order operations stay reliable even if mail is temporarily unavailable.
 */
export async function sendBuySellerOrderEmail({
  eventType,
  order,
  buyerEmail = "",
  sellerEmail = "",
  actorRole = "system",
  actorName = "",
  note = "",
}) {
  const endpoint = (
    process.env.BUY_SELLER_MAIL_URL ||
    process.env.APP_SCRIPT_URL ||
    ""
  ).trim();
  const secret = (
    process.env.BUY_SELLER_MAIL_SECRET ||
    process.env.APP_SCRIPT_SECRET ||
    ""
  ).trim();

  if (!endpoint || !secret) {
    console.warn("[BuySeller Mail] Skipped: BUY_SELLER_MAIL_URL or secret is not configured.");
    return { sent: false, reason: "not_configured" };
  }

  if (!buyerEmail && !sellerEmail) {
    console.warn(`[BuySeller Mail] Skipped for ${order?.order_code}: no buyer/seller email found.`);
    return { sent: false, reason: "missing_recipients" };
  }

  const adminEmail = (process.env.ADMIN_EMAIL || "").trim();
  const payload = {
    action: "order_event",
    secret,
    event_type: eventType,
    actor_role: actorRole,
    actor_name: actorName,
    note: String(note || "").slice(0, 500),
    admin_email: adminEmail,
    buyer_email: String(buyerEmail || "").trim(),
    seller_email: String(sellerEmail || "").trim(),
    website_url: (process.env.ALLOWED_ORIGINS || "").split(",")[0]?.trim() || "",
    order: {
      order_code: order.order_code,
      status: order.status,
      fish_name: order.fish_name,
      quantity: order.quantity,
      unit: order.unit,
      unit_price: order.unit_price,
      total_price: order.total_price,
      delivery_type: order.delivery_type,
      payment_method: order.payment_method,
      delivery_slot: order.delivery_slot,
      buyer_name: order.buyer_name,
      buyer_phone: order.buyer_phone,
      buyer_alt_phone: order.buyer_alt_phone || "",
      delivery_address: order.delivery_address || "",
      landmark: order.landmark || "",
      pincode: order.pincode || "",
      farm_name: order.farm_name,
      seller_name: order.seller_name,
      farm_phone: order.farm_phone,
      farm_location: order.farm_location || "",
      courier_name: order.courier_name || "",
      courier_phone: order.courier_phone || "",
      vehicle_number: order.vehicle_number || "",
      estimated_delivery: order.estimated_delivery || "",
      note: order.note || "",
    },
    timestamp: new Date().toISOString(),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const result = await response.json().catch(() => ({}));
    if (!result || result.success !== true) {
      console.warn("[BuySeller Mail] Apps Script rejected:", result);
      return { sent: false, reason: result?.error || "rejected" };
    }
    return { sent: true };
  } catch (err) {
    console.warn(`[BuySeller Mail] Failed (${eventType} / ${order?.order_code}):`, err.message);
    return { sent: false, reason: err.message };
  } finally {
    clearTimeout(timer);
  }
}
