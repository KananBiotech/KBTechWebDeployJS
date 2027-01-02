import { apiRequest, getApiBaseUrl } from "../Actions/api.js";

const API_URL = getApiBaseUrl();

export const COMMUNITY_CATEGORIES = [
  "All",
  "Fresh Fish",
  "Fish Seed & Fingerlings",
  "Shrimp & Prawn",
  "Dry Fish",
  "Fish Feed & Medicine",
  "Pond Equipment",
  "Other",
];

export const LISTING_UNITS = [
  "kg",
  "quintal",
  "piece",
  "1000 fry",
  "bag",
  "pack",
  "lot",
];

export const FARMING_TYPES = [
  "Earthen Pond",
  "Biofloc",
  "RAS",
  "Cage Culture",
  "Hatchery",
  "Other",
];

export const DELIVERY_OPTIONS = ["Both", "Farm Pickup", "Local Delivery"];

export const PAYMENT_METHODS = [
  "Cash on Delivery",
  "Pay at Farm Pickup",
  "UPI / Bank Transfer",
];

export const DELIVERY_SLOTS = [
  "Morning (6 AM – 10 AM)",
  "Midday (10 AM – 2 PM)",
  "Evening (3 PM – 7 PM)",
];

export const ORDER_STEPS = [
  { key: "pending", label: "Order Placed", short: "Placed" },
  { key: "confirmed", label: "Confirmed", short: "Confirmed" },
  { key: "packed", label: "Harvested & Packed", short: "Packed" },
  { key: "out_for_delivery", label: "Out for Delivery", short: "On the Way", pickupLabel: "Ready for Pickup", pickupShort: "Ready" },
  { key: "delivered", label: "Delivered", short: "Delivered", pickupLabel: "Picked Up", pickupShort: "Picked Up" },
];

export const POPULAR_FISH = [
  "Rohu",
  "Catla",
  "Mrigal",
  "Tilapia",
  "Pangasius",
  "Pabda",
  "Magur",
  "Koi",
  "Singi",
  "Tiger Prawn",
  "Golda Prawn",
  "Rohu Fingerlings",
];

export const DISTANCE_FILTERS = [
  { label: "Any distance", value: "" },
  { label: "Within 25 km", value: "25" },
  { label: "Within 50 km", value: "50" },
  { label: "Within 100 km", value: "100" },
  { label: "Within 250 km", value: "250" },
];

export const SORT_OPTIONS = [
  { label: "Recommended (Nearby · Low → High)", value: "recommended" },
  { label: "Nearest First", value: "nearest" },
  { label: "Lowest Price First", value: "price_asc" },
  { label: "Newest Harvest", value: "newest" },
];

/**
 * Compresses an uploaded image client-side via Canvas to a clean JPEG data URL
 * so uploads work reliably on Vercel serverless + MongoDB without external buckets.
 */
export async function compressImageFile(file, { maxDim = 960, quality = 0.78 } = {}) {
  if (!file || !file.type?.startsWith("image/")) {
    throw new Error("Please select a valid image file (JPG, PNG, or WebP).");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Image file is too large (max 15 MB before compression).");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode image file."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 2_000_000) {
          resolve(canvas.toDataURL("image/jpeg", 0.58));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export const COMPANY_NAME = "Kanan Biotech Pvt. Ltd. (KBTech)";

export function formatINR(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function cleanPhoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

export function formatWhatsAppNumber(phone) {
  const digits = cleanPhoneDigits(phone);
  if (digits.length < 7) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

export function buildTelHref(phone) {
  const raw = String(phone || "").trim();
  const digits = cleanPhoneDigits(raw);
  if (digits.length < 7) return "";
  return `tel:${raw.startsWith("+") ? `+${digits}` : digits}`;
}

export function buildSmsHref(phone, message = "") {
  const raw = String(phone || "").trim();
  const digits = cleanPhoneDigits(raw);
  if (digits.length < 7) return "";
  const target = raw.startsWith("+") ? `+${digits}` : digits;
  return message ? `sms:${target}?body=${encodeURIComponent(message)}` : `sms:${target}`;
}

export function buildWhatsAppHref(phone, message = "") {
  const waNum = formatWhatsAppNumber(phone);
  if (!waNum) return "";
  return message
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${waNum}`;
}

export function buildBuyerOrderMessage({
  order = null,
  listing = null,
  quantity = null,
  buyerName = "",
  buyerPhone = "",
  buyerAltPhone = "",
  deliveryType = "",
  deliverySlot = "",
  paymentMethod = "",
  deliveryAddress = "",
  landmark = "",
  pincode = "",
  note = "",
} = {}) {
  const isPlaced = Boolean(order);
  const sellerName =
    order?.farm_name || listing?.farm?.owner_name || listing?.farm?.name || "Seller";
  const itemName = order?.fish_name || listing?.fish_name || "Item";
  const unit = order?.unit || listing?.unit || "kg";
  const qty = Number(order?.quantity ?? quantity ?? listing?.min_order ?? 1);
  const unitPrice = Number(order?.unit_price ?? listing?.price ?? 0);
  const total = Number(order?.total_price ?? qty * unitPrice);
  const effectiveDeliveryType = order?.delivery_type || deliveryType || listing?.delivery_option || "";
  const effectiveSlot = order?.delivery_slot || deliverySlot || "";
  const effectivePayment = order?.payment_method || paymentMethod || "";
  const effectiveBuyerName = order?.buyer_name || buyerName || "";
  const effectiveBuyerPhone = order?.buyer_phone || buyerPhone || "";
  const effectiveAltPhone = order?.buyer_alt_phone || buyerAltPhone || "";
  const effectiveAddress = order?.delivery_address || deliveryAddress || "";
  const effectiveLandmark = order?.landmark || landmark || "";
  const effectivePincode = order?.pincode || pincode || "";
  const effectiveNote = order?.note || note || "";

  const lines = [
    `*${COMPANY_NAME}*`,
    isPlaced ? `New Order Request (Order ID: ${order.order_code})` : "New Order Inquiry",
    "",
    `Hello ${sellerName},`,
    isPlaced
      ? `I have placed an order on *${COMPANY_NAME}* with the following details:`
      : `I am interested in buying from your listing on *${COMPANY_NAME}*:`,
    "",
  ];

  if (order?.order_code) lines.push(`• Order ID: ${order.order_code}`);
  lines.push(`• Item: ${itemName}`);
  lines.push(`• Quantity: ${qty} ${unit}`);
  if (unitPrice > 0) lines.push(`• Rate: ${formatINR(unitPrice)} / ${unit}`);
  if (total > 0) lines.push(`• Total Payable: ${formatINR(total)}`);
  if (effectiveDeliveryType) lines.push(`• Delivery: ${effectiveDeliveryType}`);
  if (effectiveSlot) lines.push(`• Preferred Slot: ${effectiveSlot}`);
  if (effectivePayment) lines.push(`• Payment: ${effectivePayment}`);

  if (effectiveBuyerName || effectiveBuyerPhone) {
    lines.push("");
    lines.push("*Buyer Details:*");
    if (effectiveBuyerName) lines.push(`• Name: ${effectiveBuyerName}`);
    if (effectiveBuyerPhone) lines.push(`• Phone: ${effectiveBuyerPhone}`);
    if (effectiveAltPhone) lines.push(`• Alt Phone: ${effectiveAltPhone}`);
  }

  if (effectiveDeliveryType === "Local Delivery" && effectiveAddress) {
    const addrParts = [
      effectiveAddress,
      effectiveLandmark ? `Near ${effectiveLandmark}` : "",
      effectivePincode ? `PIN: ${effectivePincode}` : "",
    ].filter(Boolean);
    lines.push(`• Delivery Address: ${addrParts.join(", ")}`);
  }

  if (effectiveNote) {
    lines.push(`• Note: ${effectiveNote}`);
  }

  lines.push("");
  lines.push(
    isPlaced
      ? `Please confirm availability and delivery/pickup details. — Sent via ${COMPANY_NAME}`
      : `Please let me know availability and confirmation. — Sent via ${COMPANY_NAME}`,
  );

  return lines.join("\n");
}

export function buildSellerOrderMessage(order) {
  if (!order) return "";
  const lines = [
    `*${COMPANY_NAME}*`,
    `Order Update (Order ID: ${order.order_code})`,
    "",
    `Hello ${order.buyer_name || "Buyer"},`,
    `Regarding your order on *${COMPANY_NAME}*:`,
    `• Item: ${order.quantity} ${order.unit} ${order.fish_name}`,
    `• Total: ${formatINR(order.total_price)}`,
    `• Delivery: ${order.delivery_type}${order.delivery_slot ? ` (${order.delivery_slot})` : ""}`,
  ];
  if (order.status) lines.push(`• Status: ${order.status}`);
  if (order.farm_name) lines.push(`• Farm: ${order.farm_name}`);
  lines.push("");
  lines.push(`Thank you for ordering via ${COMPANY_NAME}.`);
  return lines.join("\n");
}

export async function fetchCommunityStats() {
  const res = await fetch(`${API_URL}/api/community/stats/`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Unable to load community stats.");
  return data;
}

export async function geocodeLocation(query) {
  const qs = new URLSearchParams({ q: query });
  const res = await fetch(`${API_URL}/api/community/geocode/?${qs}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not search location.");
  return data.results || [];
}

export async function fetchCommunityListings(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      qs.set(k, String(v));
    }
  });
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  if (params.mine === "true" || params.mine === true) {
    return apiRequest(`/api/community/listings/${suffix}`);
  }
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("access_token") || sessionStorage.getItem("access_token")
      : null;
  const res = await fetch(`${API_URL}/api/community/listings/${suffix}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Unable to load listings.");
  return data;
}

export async function fetchLatestCommunityListings({ since = "", limit = 10 } = {}) {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (since) qs.set("since", since);
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("access_token") || sessionStorage.getItem("access_token")
      : null;
  const res = await fetch(`${API_URL}/api/community/latest-listings/?${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Unable to check latest listings.");
  return data;
}

export async function createCommunityListing(payload) {
  const data = await apiRequest("/api/community/listings/", {
    method: "POST",
    body: payload,
  });
  return data.listing;
}

export async function analyzeSellFishPhoto(imageDataUrl) {
  return apiRequest("/api/community/analyze-fish-photo/", {
    method: "POST",
    body: { image: imageDataUrl },
  });
}

export async function updateCommunityListingWithMeta(id, updates) {
  return apiRequest(`/api/community/listings/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: updates,
  });
}

export async function updateCommunityListing(id, updates) {
  const data = await updateCommunityListingWithMeta(id, updates);
  return data.listing;
}

export async function deleteCommunityListing(id) {
  return apiRequest(`/api/community/listings/${encodeURIComponent(id)}/`, {
    method: "DELETE",
  });
}

export async function placeCommunityOrder(listingId, payload) {
  const data = await apiRequest(
    `/api/community/listings/${encodeURIComponent(listingId)}/orders/`,
    {
      method: "POST",
      body: payload,
    },
  );
  return data.order;
}

export async function fetchCommunityOrders(role = "all") {
  const qs = new URLSearchParams({ role });
  return apiRequest(`/api/community/orders/?${qs}`);
}

export async function updateCommunityOrderStatus(orderId, statusOrPayload) {
  const body =
    typeof statusOrPayload === "string"
      ? { status: statusOrPayload }
      : statusOrPayload;
  const data = await apiRequest(`/api/community/orders/${encodeURIComponent(orderId)}/`, {
    method: "PATCH",
    body,
  });
  return data.order;
}

export async function fetchSellerSummary() {
  return apiRequest("/api/community/seller-summary/");
}
