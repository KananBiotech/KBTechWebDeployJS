import { apiRequest } from "../Actions/api.js";

const API_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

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

export function formatINR(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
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

export async function createCommunityListing(payload) {
  const data = await apiRequest("/api/community/listings/", {
    method: "POST",
    body: payload,
  });
  return data.listing;
}

export async function updateCommunityListing(id, updates) {
  const data = await apiRequest(`/api/community/listings/${encodeURIComponent(id)}/`, {
    method: "PATCH",
    body: updates,
  });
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
