import { Router } from "express";
import { ObjectId } from "mongodb";
import { authenticatedUser, cleanLocation, findUserById, toIsoOrNull } from "../lib/authUtils.js";
import { sendBuySellerOrderEmail } from "../lib/emailDelivery.js";
import {
  analyzeSellFishImage,
  uploadSellFishPhotoToDrive,
} from "../lib/fishImageValidator.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import {
  broadcastNewProductPush,
  broadcastProductRestockedPush,
  sendOrderPlacedPush,
  sendOrderUpdatePush,
} from "../lib/push.js";

const router = Router();

export const LISTING_CATEGORIES = [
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

export const DELIVERY_OPTIONS = ["Farm Pickup", "Local Delivery", "Both"];
export const LISTING_STATUSES = ["available", "limited", "sold"];
export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "packed",
  "out_for_delivery",
  "delivered",
  "completed",
  "cancelled",
];

export const PAYMENT_METHODS = [
  "Cash on Delivery",
  "Pay at Farm Pickup",
  "UPI / Bank Transfer",
];

export function eventTypeForOrderStatus(status, previousStatus = null) {
  if (status === previousStatus) return "tracking_updated";
  switch (status) {
    case "pending":
      return "order_placed";
    case "confirmed":
      return "order_confirmed";
    case "packed":
      return "order_packed";
    case "out_for_delivery":
      return "order_out_for_delivery";
    case "delivered":
    case "completed":
      return "order_delivered";
    case "cancelled":
      return "order_cancelled";
    default:
      return "tracking_updated";
  }
}

export function statusLabel(status, deliveryType = "Local Delivery") {
  switch (status) {
    case "pending":
      return "Order Placed";
    case "confirmed":
      return "Confirmed by Farm";
    case "packed":
      return "Harvested & Packed";
    case "out_for_delivery":
      return deliveryType === "Farm Pickup" ? "Ready for Pickup" : "Out for Delivery";
    case "delivered":
    case "completed":
      return deliveryType === "Farm Pickup" ? "Picked Up" : "Delivered";
    case "cancelled":
      return "Cancelled";
    default:
      return String(status || "Order Placed");
  }
}

function generateOrderCode() {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `KBT-${num}`;
}

const MAX_IMAGE_DATA_URL_LEN = 2_200_000; // ~1.6 MB binary image after base64

/**
 * Haversine great-circle distance in kilometers between two GPS points.
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function normStr(val) {
  return String(val ?? "").trim().toLowerCase();
}

/**
 * Computes how well a listing matches the buyer's location.
 * Lower tier number = closer/preferred!
 *   0: <= 15 km OR same area/city
 *   1: <= 50 km OR same district
 *   2: <= 150 km OR same state
 *   3: > 150 km or location unknown
 */
export function computeProximity(listingLoc, buyerLoc) {
  const hasBuyerGps =
    buyerLoc && Number.isFinite(buyerLoc.lat) && Number.isFinite(buyerLoc.lon);
  const hasListingGps =
    listingLoc && Number.isFinite(listingLoc.lat) && Number.isFinite(listingLoc.lon);

  let distanceKm = null;
  if (hasBuyerGps && hasListingGps) {
    distanceKm = haversineKm(buyerLoc.lat, buyerLoc.lon, listingLoc.lat, listingLoc.lon);
    let tier = 3;
    if (distanceKm <= 15) tier = 0;
    else if (distanceKm <= 50) tier = 1;
    else if (distanceKm <= 150) tier = 2;
    const label = distanceKm < 1 ? "Under 1 km away" : `${distanceKm.toFixed(1)} km away`;
    return { distanceKm, tier, label, matchedBy: "gps" };
  }

  if (buyerLoc && listingLoc) {
    const bArea = normStr(buyerLoc.area);
    const bCity = normStr(buyerLoc.city);
    const bDistrict = normStr(buyerLoc.district);
    const bState = normStr(buyerLoc.state);

    const lArea = normStr(listingLoc.area);
    const lCity = normStr(listingLoc.city);
    const lDistrict = normStr(listingLoc.district);
    const lState = normStr(listingLoc.state);

    if ((bArea && lArea && bArea === lArea) || (bCity && lCity && bCity === lCity)) {
      return { distanceKm: null, tier: 0, label: "Same city/area", matchedBy: "city" };
    }
    if (bDistrict && lDistrict && bDistrict === lDistrict) {
      return { distanceKm: null, tier: 1, label: "Same district", matchedBy: "district" };
    }
    if (bState && lState && bState === lState) {
      return { distanceKm: null, tier: 2, label: "Same state", matchedBy: "state" };
    }
  }

  return { distanceKm: null, tier: 3, label: "", matchedBy: "none" };
}

/**
 * Scores how well a listing matches the buyer's requested fish/search query.
 */
export function computeRelevanceScore(listing, rawQuery) {
  const q = normStr(rawQuery);
  if (!q) return 1;

  const tokens = q.split(/\s+/).filter(Boolean);
  const name = normStr(listing.fish_name || listing.title);
  const category = normStr(listing.category);
  const farming = normStr(listing.farming_type);
  const desc = normStr(listing.description);
  const farmName = normStr(listing.farm?.name);
  const locText = normStr(
    [
      listing.farm?.location?.area,
      listing.farm?.location?.city,
      listing.farm?.location?.district,
      listing.farm?.location?.state,
    ]
      .filter(Boolean)
      .join(" "),
  );

  if (name === q) return 100;
  if (name.startsWith(q)) return 85;
  if (name.includes(q)) return 70;

  let score = 0;
  for (const tok of tokens) {
    if (name.includes(tok)) score += 30;
    else if (category.includes(tok)) score += 18;
    else if (farming.includes(tok)) score += 14;
    else if (farmName.includes(tok)) score += 12;
    else if (desc.includes(tok)) score += 8;
    else if (locText.includes(tok)) score += 6;
  }
  return score;
}

/**
 * Ranks listings for buyers:
 * - "recommended" (default): matching fish first -> nearby location tier 1st -> price LOW to HIGH -> closer distance -> newest
 * - "nearest": distance/proximity tier -> price LOW to HIGH
 * - "price_asc": price LOW to HIGH -> proximity tier
 * - "newest": newest created_at
 */
export function rankListings(listings, { query = "", buyerLoc = null, sort = "recommended" } = {}) {
  const hasBuyerLoc = Boolean(
    buyerLoc &&
      (Number.isFinite(buyerLoc.lat) ||
        buyerLoc.area ||
        buyerLoc.city ||
        buyerLoc.district ||
        buyerLoc.state),
  );
  const hasQuery = Boolean(normStr(query));

  const enriched = listings.map((item) => {
    const prox = computeProximity(item.farm?.location, buyerLoc);
    const relevance = computeRelevanceScore(item, query);
    return {
      ...item,
      distance_km: prox.distanceKm,
      proximity_tier: prox.tier,
      proximity_label: prox.label,
      relevance_score: relevance,
      is_best_match: false,
      is_lowest_nearby: false,
    };
  });

  const filtered = hasQuery ? enriched.filter((x) => x.relevance_score > 0) : enriched;

  filtered.sort((a, b) => {
    if (sort === "newest") {
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    }
    if (sort === "price_asc") {
      if (a.price !== b.price) return a.price - b.price;
      if (a.proximity_tier !== b.proximity_tier) return a.proximity_tier - b.proximity_tier;
      return (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
    }
    if (sort === "nearest") {
      if (a.proximity_tier !== b.proximity_tier) return a.proximity_tier - b.proximity_tier;
      const dDiff = (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
      if (dDiff !== 0) return dDiff;
      return a.price - b.price;
    }

    // Default: "recommended" — prefer matching fish, then NEARBY LOCATION 1st, then PRICE LOW → HIGH!
    if (hasQuery) {
      const aStrong = a.relevance_score >= 30 ? 1 : 0;
      const bStrong = b.relevance_score >= 30 ? 1 : 0;
      if (aStrong !== bStrong) return bStrong - aStrong;
    }
    if (hasBuyerLoc && a.proximity_tier !== b.proximity_tier) {
      return a.proximity_tier - b.proximity_tier;
    }
    if (a.price !== b.price) return a.price - b.price;
    if (hasBuyerLoc) {
      const dDiff = (a.distance_km ?? 99999) - (b.distance_km ?? 99999);
      if (dDiff !== 0) return dDiff;
    }
    if (b.relevance_score !== a.relevance_score) return b.relevance_score - a.relevance_score;
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });

  // Tag "Lowest Price Nearby" inside the closest available tier
  const active = filtered.filter((x) => x.status !== "sold");
  if (active.length > 0 && hasBuyerLoc) {
    const closestTier = Math.min(...active.map((x) => x.proximity_tier));
    if (closestTier < 3) {
      const inClosest = active.filter((x) => x.proximity_tier === closestTier);
      const minPrice = Math.min(...inClosest.map((x) => x.price));
      for (const item of inClosest) {
        if (item.price === minPrice) item.is_lowest_nearby = true;
      }
    }
  }
  if (active.length > 0 && (hasBuyerLoc || hasQuery)) {
    active[0].is_best_match = true;
  }

  return filtered;
}

function validateImageUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:image/")) {
    const okMime = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
    if (!okMime) {
      throw new Error("Only JPEG, PNG, WebP, or GIF image uploads are supported.");
    }
    if (trimmed.length > MAX_IMAGE_DATA_URL_LEN) {
      throw new Error("Image is too large. Please upload a smaller image (under 1.5 MB).");
    }
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 1000) {
    return trimmed;
  }
  throw new Error("Please upload a valid image file or provide an https:// image URL.");
}

function serializeListing(doc) {
  const farmLoc = doc.farm?.location || null;
  return {
    id: String(doc._id),
    seller_id: String(doc.seller_id || ""),
    seller_name: doc.seller_name || "Farmer",
    fish_name: doc.fish_name || doc.title || "",
    category: doc.category || "Fresh Fish",
    price: Number(doc.price || 0),
    unit: doc.unit || "kg",
    quantity: Number(doc.quantity || 0),
    min_order: Number(doc.min_order || 1),
    avg_weight: doc.avg_weight || "",
    freshness: doc.freshness || "Fresh Harvest",
    harvest_date: doc.harvest_date || "",
    farming_type: doc.farming_type || "Earthen Pond",
    delivery_option: doc.delivery_option || "Both",
    description: doc.description || "",
    image_url: doc.image_url || "",
    status: doc.status || "available",
    farm: {
      name: doc.farm?.name || "",
      owner_name: doc.farm?.owner_name || doc.seller_name || "Farmer",
      phone: doc.farm?.phone || "",
      whatsapp: doc.farm?.whatsapp || doc.farm?.phone || "",
      farm_size: doc.farm?.farm_size || "",
      location: farmLoc,
    },
    views: Number(doc.views || 0),
    orders_count: Number(doc.orders_count || 0),
    restocked_at: toIsoOrNull(doc.restocked_at),
    created_at: toIsoOrNull(doc.created_at),
    updated_at: toIsoOrNull(doc.updated_at),
  };
}

function serializeOrder(doc) {
  const deliveryType = doc.delivery_type || "Farm Pickup";
  const rawHistory = Array.isArray(doc.tracking_history) ? doc.tracking_history : [];
  const trackingHistory = rawHistory.length
    ? rawHistory.map((ev) => ({
        status: ev.status || "pending",
        label: ev.label || statusLabel(ev.status, deliveryType),
        note: ev.note || "",
        by_role: ev.by_role || "system",
        by_name: ev.by_name || "",
        at: toIsoOrNull(ev.at),
      }))
    : [
        {
          status: doc.status || "pending",
          label: statusLabel(doc.status || "pending", deliveryType),
          note: "Order created on KBTech Farmer Community",
          by_role: "buyer",
          by_name: doc.buyer_name || "",
          at: toIsoOrNull(doc.created_at),
        },
      ];

  return {
    id: String(doc._id),
    order_code: doc.order_code || `KBT-${String(doc._id).slice(-6).toUpperCase()}`,
    listing_id: String(doc.listing_id || ""),
    fish_name: doc.fish_name || "",
    image_url: doc.image_url || "",
    unit: doc.unit || "kg",
    unit_price: Number(doc.unit_price || 0),
    quantity: Number(doc.quantity || 0),
    total_price: Number(doc.total_price || 0),
    delivery_type: deliveryType,
    payment_method: doc.payment_method || (deliveryType === "Farm Pickup" ? "Pay at Farm Pickup" : "Cash on Delivery"),
    delivery_slot: doc.delivery_slot || "Morning (6 AM – 10 AM)",
    buyer_id: String(doc.buyer_id || ""),
    buyer_name: doc.buyer_name || "",
    buyer_phone: doc.buyer_phone || "",
    buyer_alt_phone: doc.buyer_alt_phone || "",
    delivery_address: doc.delivery_address || "",
    landmark: doc.landmark || "",
    pincode: doc.pincode || "",
    note: doc.note || "",
    seller_id: String(doc.seller_id || ""),
    seller_name: doc.seller_name || "",
    farm_name: doc.farm_name || "",
    farm_phone: doc.farm_phone || "",
    farm_whatsapp: doc.farm_whatsapp || doc.farm_phone || "",
    farm_location: doc.farm_location || "",
    courier_name: doc.courier_name || "",
    courier_phone: doc.courier_phone || "",
    vehicle_number: doc.vehicle_number || "",
    estimated_delivery: doc.estimated_delivery || "",
    status: doc.status === "completed" ? "delivered" : doc.status || "pending",
    tracking_history: trackingHistory,
    created_at: toIsoOrNull(doc.created_at),
    updated_at: toIsoOrNull(doc.updated_at),
  };
}

function parseBuyerLocation(query) {
  const latRaw = query?.lat;
  const lonRaw = query?.lon;
  const lat =
    latRaw !== undefined && latRaw !== null && latRaw !== "" ? Number.parseFloat(latRaw) : null;
  const lon =
    lonRaw !== undefined && lonRaw !== null && lonRaw !== "" ? Number.parseFloat(lonRaw) : null;
  const loc = {
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    area: String(query?.area || "").trim(),
    city: String(query?.city || "").trim(),
    district: String(query?.district || "").trim(),
    state: String(query?.state || "").trim(),
  };
  if (
    loc.lat === null &&
    loc.lon === null &&
    !loc.area &&
    !loc.city &&
    !loc.district &&
    !loc.state
  ) {
    return null;
  }
  return loc;
}

// ── GET /api/community/stats ─────────────────────────────────
router.get("/stats", async (_req, res) => {
  try {
    const db = await getDatabase();
    const docs = await db
      .collection("community_listings")
      .find({ status: { $ne: "sold" } }, { projection: { seller_id: 1, fish_name: 1, price: 1, unit: 1, farm: 1 } })
      .toArray();

    const farms = new Set();
    const species = new Set();
    const districts = new Set();
    let kgSum = 0;
    let kgCount = 0;

    for (const d of docs) {
      if (d.seller_id) farms.add(String(d.seller_id));
      if (d.fish_name) species.add(normStr(d.fish_name));
      const dist = d.farm?.location?.district || d.farm?.location?.city || d.farm?.location?.state;
      if (dist) districts.add(normStr(dist));
      if (d.unit === "kg" && Number(d.price) > 0) {
        kgSum += Number(d.price);
        kgCount += 1;
      }
    }

    return res.json({
      active_listings: docs.length,
      farms_count: farms.size,
      species_count: species.size,
      districts_count: districts.size,
      avg_price_per_kg: kgCount > 0 ? Math.round(kgSum / kgCount) : null,
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── GET /api/community/geocode?q=... ─────────────────────────
router.get("/geocode", async (req, res) => {
  const q = String(req.query?.q || "").trim();
  if (q.length < 2) {
    return res.status(400).json({ error: "Enter at least 2 characters to search a location." });
  }

  try {
    const qs = new URLSearchParams({ name: q, count: "5", language: "en", format: "json" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${qs}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = await resp.json();
      const results = (data?.results || []).map((item) => {
        const display = [item.name, item.admin2, item.admin1, item.country]
          .filter(Boolean)
          .join(", ");
        return {
          city: item.name || "",
          district: item.admin2 || item.name || "",
          state: item.admin1 || "",
          country: item.country || "India",
          lat: Number(item.latitude),
          lon: Number(item.longitude),
          display_name: display,
        };
      });
      if (results.length > 0) return res.json({ results });
    }
  } catch {
    // Fallback below
  }

  try {
    const qs = new URLSearchParams({ q, format: "jsonv2", addressdetails: "1", limit: "5" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`https://nominatim.openstreetmap.org/search?${qs}`, {
      headers: { "User-Agent": "KBTech-KananBiotech/1.0 (info@kananbiotech.com)" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const rows = await resp.json();
      const results = (rows || []).map((r) => {
        const addr = r.address || {};
        const city = addr.city || addr.town || addr.village || r.name || "";
        const district = String(addr.state_district || addr.county || addr.district || "")
          .replace(/ District/gi, "")
          .trim();
        const state = addr.state || "";
        return {
          city,
          district: district || city,
          state,
          country: addr.country || "India",
          lat: Number.parseFloat(r.lat),
          lon: Number.parseFloat(r.lon),
          display_name: [city, district, state].filter(Boolean).join(", ") || r.display_name || q,
        };
      });
      return res.json({ results });
    }
  } catch {
    // Ignore
  }

  return res.json({ results: [] });
});

export function redactListingForGuest(item) {
  return {
    ...item,
    privacy_locked: true,
    farm: {
      name: "Verified KBTech Farm",
      owner_name: "Verified Farmer",
      phone: "",
      whatsapp: "",
      farm_size: "",
      location: {
        area: "",
        city: "",
        district: "",
        state: item.farm?.location?.state || "",
        country: item.farm?.location?.country || "India",
        pincode: "",
        display_name: "",
        lat: null,
        lon: null,
        source: "redacted",
      },
    },
  };
}

// ── GET /api/community/latest-listings ───────────────────────
// Lightweight public feed for Android/iOS new-product alerts (respects guest privacy).
router.get("/latest-listings", async (req, res) => {
  try {
    const db = await getDatabase();
    const viewer = await authenticatedUser(req).catch(() => null);
    const isAuthed = Boolean(viewer);

    const parsedLimit = Number.parseInt(req.query?.limit || "10", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 15) : 10;

    const mongoQuery = { status: { $ne: "sold" } };
    if (viewer?.id) {
      // Do not notify sellers about their own newly posted listings.
      mongoQuery.seller_id = { $ne: viewer.id };
    }

    const sinceRaw = String(req.query?.since || "").trim();
    let sinceDate = null;
    if (sinceRaw) {
      const parsed = new Date(sinceRaw);
      if (!Number.isNaN(parsed.getTime())) {
        sinceDate = parsed;
        mongoQuery.$or = [
          { created_at: { $gt: sinceDate } },
          { restocked_at: { $gt: sinceDate } },
        ];
      }
    }

    const docs = await db
      .collection("community_listings")
      .find(mongoQuery, {
        projection: {
          fish_name: 1,
          title: 1,
          category: 1,
          price: 1,
          unit: 1,
          quantity: 1,
          status: 1,
          image_url: 1,
          seller_id: 1,
          seller_name: 1,
          "farm.name": 1,
          "farm.location.area": 1,
          "farm.location.city": 1,
          "farm.location.district": 1,
          "farm.location.state": 1,
          "farm.location.country": 1,
          "farm.location.display_name": 1,
          restocked_at: 1,
          created_at: 1,
        },
      })
      .sort({ restocked_at: -1, created_at: -1 })
      .limit(limit)
      .toArray();

    const listings = docs.map((doc) => {
      const rawImg = typeof doc.image_url === "string" ? doc.image_url.trim() : "";
      const safeImageUrl = /^https?:\/\//i.test(rawImg) ? rawImg : "";
      const restockedAtIso = toIsoOrNull(doc.restocked_at);
      const isRestock = Boolean(
        doc.restocked_at && (!doc.created_at || new Date(doc.restocked_at) > new Date(doc.created_at)),
      );
      const item = {
        id: String(doc._id),
        seller_id: String(doc.seller_id || ""),
        fish_name: doc.fish_name || doc.title || "Fresh Fish",
        category: doc.category || "Fresh Fish",
        price: Number(doc.price || 0),
        unit: doc.unit || "kg",
        quantity: Number(doc.quantity || 0),
        status: doc.status || "available",
        image_url: safeImageUrl,
        restocked_at: restockedAtIso,
        is_restock: isRestock,
        created_at: toIsoOrNull(doc.created_at),
        farm: {
          name: doc.farm?.name || "",
          location: {
            area: doc.farm?.location?.area || "",
            city: doc.farm?.location?.city || "",
            district: doc.farm?.location?.district || "",
            state: doc.farm?.location?.state || "",
            country: doc.farm?.location?.country || "India",
            display_name: doc.farm?.location?.display_name || "",
          },
        },
      };
      return isAuthed ? { ...item, privacy_locked: false } : redactListingForGuest(item);
    });

    return res.json({
      listings,
      server_time: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── GET /api/community/listings ──────────────────────────────
router.get("/listings", async (req, res) => {
  try {
    const db = await getDatabase();
    const viewer = await authenticatedUser(req).catch(() => null);
    const mineOnly = String(req.query?.mine || "").toLowerCase() === "true";

    const mongoQuery = {};
    if (mineOnly) {
      if (!viewer) return res.status(401).json({ error: "Please sign in to view your listings." });
      mongoQuery.seller_id = viewer.id;
    } else if (String(req.query?.include_sold || "").toLowerCase() !== "true") {
      mongoQuery.status = { $ne: "sold" };
    }

    const category = String(req.query?.category || "").trim();
    if (category && category !== "All") {
      mongoQuery.category = category;
    }

    const farmingType = String(req.query?.farming_type || "").trim();
    if (farmingType && farmingType !== "All") {
      mongoQuery.farming_type = farmingType;
    }

    const minPrice = Number.parseFloat(req.query?.min_price);
    const maxPrice = Number.parseFloat(req.query?.max_price);
    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      mongoQuery.price = {};
      if (Number.isFinite(minPrice)) mongoQuery.price.$gte = minPrice;
      if (Number.isFinite(maxPrice)) mongoQuery.price.$lte = maxPrice;
    }

    const docs = await db
      .collection("community_listings")
      .find(mongoQuery)
      .sort({ created_at: -1 })
      .limit(200)
      .toArray();

    const serialized = docs.map(serializeListing);
    const q = String(req.query?.q || "").trim();
    const buyerLoc = parseBuyerLocation(req.query);
    const sort = String(req.query?.sort || "recommended").trim().toLowerCase();
    const maxKmRaw = Number.parseFloat(req.query?.max_km);
    const maxKm = Number.isFinite(maxKmRaw) && maxKmRaw > 0 ? maxKmRaw : null;

    let ranked = mineOnly
      ? serialized.map((x) => ({ ...x, distance_km: null, proximity_tier: 3, proximity_label: "" }))
      : rankListings(serialized, { query: q, buyerLoc, sort });

    if (!mineOnly && maxKm !== null && buyerLoc && Number.isFinite(buyerLoc.lat)) {
      ranked = ranked.filter((item) => item.distance_km !== null && item.distance_km <= maxKm);
    }

    const isAuthed = Boolean(viewer);
    const parsedLimit = Number.parseInt(req.query?.limit || "80", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 80;
    const rawListings = ranked.slice(0, limit);

    const active = ranked.filter((x) => x.status !== "sold");
    const nearbyCount = active.filter((x) => x.proximity_tier <= 1).length;
    const prices = active.map((x) => x.price).filter((p) => p > 0);
    const rawRecommended =
      !mineOnly && (q || buyerLoc)
        ? active.slice(0, 3)
        : [];

    const redactIfGuest = (item) => (isAuthed ? { ...item, privacy_locked: false } : redactListingForGuest(item));
    const listings = rawListings.map(redactIfGuest);
    const recommended = rawRecommended.map(redactIfGuest);

    return res.json({
      listings,
      recommended,
      meta: {
        total: ranked.length,
        nearby_count: nearbyCount,
        lowest_price: prices.length ? Math.min(...prices) : null,
        has_buyer_location: Boolean(buyerLoc),
        privacy_locked: !isAuthed,
        sort,
        query: q,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── GET /api/community/listings/:id ──────────────────────────
router.get("/listings/:id", async (req, res) => {
  try {
    const viewer = await authenticatedUser(req).catch(() => null);
    if (!viewer) {
      return res.status(401).json({
        error: "Please sign in to view farm details, location, and buy this listing.",
      });
    }
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid listing id." });
    }
    const db = await getDatabase();
    const oid = new ObjectId(req.params.id);
    const doc = await db.collection("community_listings").findOneAndUpdate(
      { _id: oid },
      { $inc: { views: 1 } },
      { returnDocument: "after" },
    );
    if (!doc) return res.status(404).json({ error: "Listing not found." });

    const buyerLoc = parseBuyerLocation(req.query);
    const item = serializeListing(doc);
    const prox = computeProximity(item.farm?.location, buyerLoc);
    return res.json({
      listing: {
        ...item,
        distance_km: prox.distanceKm,
        proximity_tier: prox.tier,
        proximity_label: prox.label,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── POST /api/community/listings ─────────────────────────────
router.post("/listings", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Please sign in to post a listing." });
    }

    const body = req.body || {};
    const fishName = String(body.fish_name ?? "").trim().slice(0, 120);
    if (!fishName || fishName.length < 2) {
      return res.status(400).json({ error: "Please enter the fish or item name you want to sell." });
    }

    const category = LISTING_CATEGORIES.includes(body.category) ? body.category : "Fresh Fish";
    const price = Number.parseFloat(body.price);
    if (!Number.isFinite(price) || price <= 0 || price > 10_000_000) {
      return res.status(400).json({ error: "Please enter a valid price greater than 0." });
    }

    const unit = LISTING_UNITS.includes(body.unit) ? body.unit : "kg";
    const quantity = Number.parseFloat(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10_000_000) {
      return res.status(400).json({ error: "Please enter the available quantity." });
    }

    const minOrderRaw = Number.parseFloat(body.min_order);
    const minOrder =
      Number.isFinite(minOrderRaw) && minOrderRaw > 0 ? Math.min(minOrderRaw, quantity) : 1;

    const farmingType = FARMING_TYPES.includes(body.farming_type)
      ? body.farming_type
      : "Earthen Pond";
    const deliveryOption = DELIVERY_OPTIONS.includes(body.delivery_option)
      ? body.delivery_option
      : "Both";
    const status = LISTING_STATUSES.includes(body.status) ? body.status : "available";

    const rawFarm = body.farm && typeof body.farm === "object" ? body.farm : {};
    const farmName = String(rawFarm.name ?? body.farm_name ?? "").trim().slice(0, 120);
    if (!farmName || farmName.length < 2) {
      return res.status(400).json({ error: "Please enter your farm or business name." });
    }

    const phone = String(rawFarm.phone ?? body.phone ?? "").trim().slice(0, 30);
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      return res.status(400).json({ error: "Please enter a valid contact phone number." });
    }

    const whatsapp = String(rawFarm.whatsapp ?? body.whatsapp ?? phone).trim().slice(0, 30);
    const farmSize = String(rawFarm.farm_size ?? body.farm_size ?? "").trim().slice(0, 60);
    const ownerName = String(rawFarm.owner_name ?? user.name).trim().slice(0, 100);

    const loc = cleanLocation(rawFarm.location || body.location);
    if (!loc) {
      return res.status(400).json({
        error: "Please add your farm location (village/city, district, state, or GPS).",
      });
    }
    if (!loc.display_name) {
      loc.display_name = [...new Set([loc.area, loc.city, loc.district, loc.state].filter(Boolean))].join(", ");
    }

    let imageUrl = "";
    try {
      imageUrl = validateImageUrl(body.image_url);
    } catch (imgErr) {
      return res.status(400).json({ error: imgErr.message });
    }

    const now = new Date();
    const doc = {
      seller_id: user.id,
      seller_name: user.name,
      fish_name: fishName,
      category,
      price: Math.round(price * 100) / 100,
      unit,
      quantity: Math.round(quantity * 100) / 100,
      min_order: Math.round(minOrder * 100) / 100,
      avg_weight: String(body.avg_weight ?? "").trim().slice(0, 60),
      freshness: String(body.freshness || "Fresh Harvest").trim().slice(0, 60),
      harvest_date: String(body.harvest_date ?? "").trim().slice(0, 20),
      farming_type: farmingType,
      delivery_option: deliveryOption,
      description: String(body.description ?? "").trim().slice(0, 1500),
      image_url: imageUrl,
      status,
      farm: {
        name: farmName,
        owner_name: ownerName,
        phone,
        whatsapp,
        farm_size: farmSize,
        location: loc,
      },
      views: 0,
      orders_count: 0,
      created_at: now,
      updated_at: now,
    };

    const db = await getDatabase();
    const result = await db.collection("community_listings").insertOne(doc);
    doc._id = result.insertedId;
    const serializedListing = serializeListing(doc);
    // Await push broadcast so Vercel serverless delivers background notifications before returning.
    const pushResult = await broadcastNewProductPush(db, doc);
    return res.status(201).json({ listing: serializedListing, push_notification: pushResult });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── PATCH /api/community/listings/:id ────────────────────────
router.patch("/listings/:id", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid listing id." });
    }

    const oid = new ObjectId(req.params.id);
    const body = req.body || {};
    const updates = { updated_at: new Date() };

    if (LISTING_STATUSES.includes(body.status)) updates.status = body.status;
    if (body.price !== undefined) {
      const p = Number.parseFloat(body.price);
      if (Number.isFinite(p) && p > 0) updates.price = Math.round(p * 100) / 100;
    }
    if (body.quantity !== undefined) {
      const q = Number.parseFloat(body.quantity);
      if (Number.isFinite(q) && q >= 0) updates.quantity = Math.round(q * 100) / 100;
    }
    if (body.min_order !== undefined) {
      const m = Number.parseFloat(body.min_order);
      if (Number.isFinite(m) && m > 0) updates.min_order = Math.round(m * 100) / 100;
    }
    if (typeof body.description === "string") {
      updates.description = body.description.trim().slice(0, 1500);
    }
    if (typeof body.fish_name === "string" && body.fish_name.trim().length >= 2) {
      updates.fish_name = body.fish_name.trim().slice(0, 120);
    }

    const db = await getDatabase();
    const existing = await db
      .collection("community_listings")
      .findOne({ _id: oid, seller_id: user.id });
    if (!existing) return res.status(404).json({ error: "Listing not found." });

    const now = updates.updated_at;
    const prevStatus = existing.status || "available";
    const prevQty = Number(existing.quantity || 0);
    const nextStatus = updates.status || prevStatus;
    const nextQty = updates.quantity !== undefined ? updates.quantity : prevQty;

    const wasUnavailable = prevStatus === "sold" || prevQty <= 0;
    const isNowAvailable = nextStatus === "available" || nextStatus === "limited";
    const restockTransition =
      wasUnavailable && isNowAvailable && (updates.status !== undefined || nextQty > 0);

    if (restockTransition) {
      updates.restocked_at = now;
    }

    const doc = await db.collection("community_listings").findOneAndUpdate(
      { _id: oid, seller_id: user.id },
      { $set: updates },
      { returnDocument: "after" },
    );
    if (!doc) return res.status(404).json({ error: "Listing not found." });

    let pushResult = null;
    if (restockTransition) {
      // Await push broadcast so Vercel serverless delivers restock alerts before returning.
      pushResult = await broadcastProductRestockedPush(db, doc);
    }

    return res.json({
      listing: serializeListing(doc),
      was_restocked: restockTransition,
      ...(pushResult ? { push_notification: pushResult } : {}),
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── DELETE /api/community/listings/:id ───────────────────────
router.delete("/listings/:id", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid listing id." });
    }
    const db = await getDatabase();
    const resDel = await db
      .collection("community_listings")
      .deleteOne({ _id: new ObjectId(req.params.id), seller_id: user.id });
    if (resDel.deletedCount === 0) {
      return res.status(404).json({ error: "Listing not found." });
    }
    return res.json({ status: "deleted" });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── POST /api/community/listings/:id/orders ──────────────────
router.post("/listings/:id/orders", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please sign in to buy from farmers." });
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid listing id." });
    }

    const db = await getDatabase();
    const oid = new ObjectId(req.params.id);
    const listing = await db.collection("community_listings").findOne({ _id: oid });
    if (!listing) return res.status(404).json({ error: "Listing not found." });
    if (listing.status === "sold") {
      return res.status(400).json({ error: "This listing is already sold out." });
    }
    if (String(listing.seller_id) === user.id) {
      return res.status(400).json({ error: "You cannot place an order on your own listing." });
    }

    const qty = Number.parseFloat(req.body?.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: "Please enter a valid order quantity." });
    }
    if (qty < Number(listing.min_order || 1)) {
      return res.status(400).json({
        error: `Minimum order for this listing is ${listing.min_order} ${listing.unit}.`,
      });
    }
    if (qty > Number(listing.quantity || 0)) {
      return res.status(400).json({
        error: `Only ${listing.quantity} ${listing.unit} available right now.`,
      });
    }

    const buyerPhone = String(req.body?.buyer_phone ?? "").trim().slice(0, 30);
    if (buyerPhone.replace(/\D/g, "").length < 7) {
      return res.status(400).json({ error: "Please enter your contact phone number." });
    }

    const deliveryType =
      req.body?.delivery_type === "Local Delivery" ? "Local Delivery" : "Farm Pickup";
    const deliveryAddress = String(req.body?.delivery_address ?? "").trim().slice(0, 300);
    if (deliveryType === "Local Delivery" && deliveryAddress.length < 5) {
      return res.status(400).json({ error: "Please provide a delivery address." });
    }

    const now = new Date();
    const unitPrice = Number(listing.price || 0);
    const totalPrice = Math.round(qty * unitPrice * 100) / 100;
    const rawPay = String(req.body?.payment_method || "").trim();
    const paymentMethod = PAYMENT_METHODS.includes(rawPay)
      ? rawPay
      : deliveryType === "Farm Pickup"
        ? "Pay at Farm Pickup"
        : "Cash on Delivery";
    const deliverySlot = String(req.body?.delivery_slot || "Morning (6 AM – 10 AM)").trim().slice(0, 60);
    const buyerName = String(req.body?.buyer_name || user.name).trim().slice(0, 100);
    const sellerUser = await findUserById(db, listing.seller_id, { email: 1 }).catch(() => null);
    const sellerEmail = sellerUser?.email ? String(sellerUser.email) : "";
    const buyerEmail = user.email ? String(user.email) : "";

    const orderDoc = {
      order_code: generateOrderCode(),
      listing_id: String(listing._id),
      fish_name: listing.fish_name,
      image_url: listing.image_url || "",
      unit: listing.unit,
      unit_price: unitPrice,
      quantity: Math.round(qty * 100) / 100,
      total_price: totalPrice,
      delivery_type: deliveryType,
      payment_method: paymentMethod,
      delivery_slot: deliverySlot,
      buyer_id: user.id,
      buyer_name: buyerName,
      buyer_email: buyerEmail,
      buyer_phone: buyerPhone,
      buyer_alt_phone: String(req.body?.buyer_alt_phone ?? "").trim().slice(0, 30),
      delivery_address: deliveryAddress,
      landmark: String(req.body?.landmark ?? "").trim().slice(0, 120),
      pincode: String(req.body?.pincode ?? "").trim().slice(0, 15),
      note: String(req.body?.note ?? "").trim().slice(0, 500),
      seller_id: String(listing.seller_id),
      seller_name: listing.seller_name,
      seller_email: sellerEmail,
      farm_name: listing.farm?.name || "",
      farm_phone: listing.farm?.phone || "",
      farm_whatsapp: listing.farm?.whatsapp || listing.farm?.phone || "",
      farm_location: listing.farm?.location?.display_name || "",
      courier_name: "",
      courier_phone: "",
      vehicle_number: "",
      estimated_delivery: "",
      status: "pending",
      tracking_history: [
        {
          status: "pending",
          label: "Order Placed",
          note: `Order received (${qty} ${listing.unit} · ${paymentMethod}). Waiting for farm confirmation.`,
          by_role: "buyer",
          by_name: buyerName,
          at: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };

    const insertRes = await db.collection("community_orders").insertOne(orderDoc);
    orderDoc._id = insertRes.insertedId;

    await db.collection("community_listings").updateOne(
      { _id: oid },
      { $inc: { orders_count: 1 }, $set: { updated_at: now } },
    );

    const serializedOrder = serializeOrder(orderDoc);
    // Await mail + background Web Push so Vercel serverless doesn't freeze before delivery finishes.
    await Promise.allSettled([
      sendBuySellerOrderEmail({
        eventType: "order_placed",
        order: serializedOrder,
        buyerEmail,
        sellerEmail,
        actorRole: "buyer",
        actorName: buyerName,
        note: orderDoc.note || "",
      }),
      sendOrderPlacedPush(db, serializedOrder),
    ]);

    return res.status(201).json({ order: serializedOrder });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── GET /api/community/orders ────────────────────────────────
router.get("/orders", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    const db = await getDatabase();
    const role = String(req.query?.role || "all").toLowerCase();

    let query;
    if (role === "buyer") query = { buyer_id: user.id };
    else if (role === "seller") query = { seller_id: user.id };
    else query = { $or: [{ buyer_id: user.id }, { seller_id: user.id }] };

    const docs = await db
      .collection("community_orders")
      .find(query)
      .sort({ created_at: -1 })
      .limit(100)
      .toArray();

    return res.json({
      orders: docs.map(serializeOrder),
      buyer_orders: docs.filter((d) => String(d.buyer_id) === user.id).map(serializeOrder),
      seller_orders: docs.filter((d) => String(d.seller_id) === user.id).map(serializeOrder),
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── GET /api/community/seller-summary ────────────────────────
router.get("/seller-summary", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    const db = await getDatabase();

    const [listings, orders] = await Promise.all([
      db.collection("community_listings").find({ seller_id: user.id }).toArray(),
      db.collection("community_orders").find({ seller_id: user.id }).toArray(),
    ]);

    const activeListings = listings.filter((l) => l.status !== "sold").length;
    const totalViews = listings.reduce((sum, l) => sum + Number(l.views || 0), 0);

    let pendingOrders = 0;
    let inTransitOrders = 0;
    let deliveredOrders = 0;
    let cancelledOrders = 0;
    let totalRevenue = 0;
    let totalUnitsSold = 0;

    for (const o of orders) {
      const s = o.status === "completed" ? "delivered" : o.status || "pending";
      if (s === "pending") pendingOrders += 1;
      else if (s === "confirmed" || s === "packed" || s === "out_for_delivery") inTransitOrders += 1;
      else if (s === "delivered") {
        deliveredOrders += 1;
        totalRevenue += Number(o.total_price || 0);
        totalUnitsSold += Number(o.quantity || 0);
      } else if (s === "cancelled") {
        cancelledOrders += 1;
      }
    }

    return res.json({
      active_listings: activeListings,
      total_listings: listings.length,
      total_views: totalViews,
      total_orders: orders.length,
      pending_orders: pendingOrders,
      in_transit_orders: inTransitOrders,
      delivered_orders: deliveredOrders,
      cancelled_orders: cancelledOrders,
      total_revenue: Math.round(totalRevenue * 100) / 100,
      total_units_sold: Math.round(totalUnitsSold * 100) / 100,
    });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── PATCH /api/community/orders/:orderId ─────────────────────
router.patch("/orders/:orderId", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ error: "Invalid order id." });
    }
    const body = req.body || {};
    const requestedStatus = body.status ? String(body.status).toLowerCase() : null;
    if (requestedStatus && !ORDER_STATUSES.includes(requestedStatus)) {
      return res.status(400).json({ error: "Invalid order status." });
    }

    const db = await getDatabase();
    const oid = new ObjectId(req.params.orderId);
    const existing = await db.collection("community_orders").findOne({ _id: oid });
    if (!existing) return res.status(404).json({ error: "Order not found." });

    const isSeller = String(existing.seller_id) === user.id;
    const isBuyer = String(existing.buyer_id) === user.id;
    if (!isSeller && !isBuyer) {
      return res.status(403).json({ error: "Not authorized to update this order." });
    }
    if (!isSeller && requestedStatus && requestedStatus !== "cancelled") {
      return res.status(403).json({ error: "Only the seller can update fulfillment tracking." });
    }

    const now = new Date();
    const nextStatus =
      requestedStatus === "completed" ? "delivered" : requestedStatus || existing.status || "pending";
    const updates = { updated_at: now, status: nextStatus };

    if (isSeller) {
      if (typeof body.courier_name === "string") {
        updates.courier_name = body.courier_name.trim().slice(0, 80);
      }
      if (typeof body.courier_phone === "string") {
        updates.courier_phone = body.courier_phone.trim().slice(0, 30);
      }
      if (typeof body.vehicle_number === "string") {
        updates.vehicle_number = body.vehicle_number.trim().slice(0, 40);
      }
      if (typeof body.estimated_delivery === "string") {
        updates.estimated_delivery = body.estimated_delivery.trim().slice(0, 80);
      }
    }

    const trackingNote = String(body.tracking_note ?? body.note ?? "").trim().slice(0, 300);
    const event = {
      status: nextStatus,
      label: statusLabel(nextStatus, existing.delivery_type),
      note:
        trackingNote ||
        (isBuyer && nextStatus === "cancelled"
          ? "Order cancelled by buyer."
          : `Status updated to ${statusLabel(nextStatus, existing.delivery_type)}.`),
      by_role: isSeller ? "seller" : "buyer",
      by_name: user.name,
      at: now,
    };

    const existingHistory = Array.isArray(existing.tracking_history)
      ? existing.tracking_history
      : [
          {
            status: existing.status || "pending",
            label: statusLabel(existing.status || "pending", existing.delivery_type),
            note: "Order placed.",
            by_role: "buyer",
            by_name: existing.buyer_name || "",
            at: existing.created_at || now,
          },
        ];

    const updated = await db.collection("community_orders").findOneAndUpdate(
      { _id: oid },
      {
        $set: {
          ...updates,
          tracking_history: [...existingHistory, event].slice(-25),
        },
      },
      { returnDocument: "after" },
    );

    // Automatically mark listing quantity reduced or sold when first transitioning to delivered
    const wasDelivered = existing.status === "delivered" || existing.status === "completed";
    if (nextStatus === "delivered" && !wasDelivered && existing.listing_id && ObjectId.isValid(existing.listing_id)) {
      const listingOid = new ObjectId(existing.listing_id);
      const listing = await db.collection("community_listings").findOne({ _id: listingOid });
      if (listing) {
        const remaining = Math.max(0, Math.round((Number(listing.quantity || 0) - Number(existing.quantity || 0)) * 100) / 100);
        const nextListingStatus = remaining <= 0 ? "sold" : remaining <= Number(listing.min_order || 1) * 2 ? "limited" : listing.status;
        await db.collection("community_listings").updateOne(
          { _id: listingOid },
          { $set: { quantity: remaining, status: nextListingStatus, updated_at: now } },
        );
      }
    }

    const serializedUpdated = serializeOrder(updated);
    let buyerEmail = updated.buyer_email || "";
    let sellerEmail = updated.seller_email || "";
    if (!buyerEmail && updated.buyer_id) {
      const bUser = await findUserById(db, updated.buyer_id, { email: 1 }).catch(() => null);
      buyerEmail = bUser?.email ? String(bUser.email) : "";
    }
    if (!sellerEmail && updated.seller_id) {
      const sUser = await findUserById(db, updated.seller_id, { email: 1 }).catch(() => null);
      sellerEmail = sUser?.email ? String(sUser.email) : "";
    }

    const previousStatus = existing.status === "completed" ? "delivered" : existing.status || "pending";
    const mailEvent = eventTypeForOrderStatus(nextStatus, previousStatus);
    await Promise.allSettled([
      sendBuySellerOrderEmail({
        eventType: mailEvent,
        order: serializedUpdated,
        buyerEmail,
        sellerEmail,
        actorRole: isSeller ? "seller" : "buyer",
        actorName: user.name,
        note: event.note,
      }),
      sendOrderUpdatePush(db, serializedUpdated, {
        actorRole: isSeller ? "seller" : "buyer",
        label: event.label,
      }),
    ]);

    return res.json({ order: serializedUpdated });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// ── POST /api/community/analyze-fish-photo ───────────────────
// Validates a live camera capture via Gemini (4-key failover).
// - Real fish:     stored in Drive under Sell Fish / <Fish Name> /  (valid: true)
// - Not real fish: stored in Drive under NotFish /                  (valid: false, form rejects)
router.post("/analyze-fish-photo", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Sign in required to verify fish photos." });
    }

    const image = String(req.body?.image || "").trim();
    if (!image) {
      return res.status(400).json({ error: "Captured fish photo is required." });
    }

    const analysis = await analyzeSellFishImage({ imageDataUrl: image });
    const isValidFish = Boolean(analysis.is_real_fish);

    const driveUpload = isValidFish
      ? await uploadSellFishPhotoToDrive({
          imageDataUrl: image,
          fishName: analysis.fish_name || "Unidentified Fish",
          sellerName: user.name || user.email || "Farmer",
          rootFolderName: "Sell Fish",
          flatFolder: false,
          reason: analysis.reason || "",
        })
      : await uploadSellFishPhotoToDrive({
          imageDataUrl: image,
          fishName: "NotFish",
          sellerName: user.name || user.email || "Farmer",
          rootFolderName: "NotFish",
          flatFolder: true,
          reason: analysis.reason || "Rejected: not a real fish photo",
        });

    try {
      const db = await getDatabase();
      await db.collection("sell_fish_uploads").insertOne({
        user_id: String(user._id || user.id || ""),
        seller_name: String(user.name || "Farmer"),
        is_real_fish: isValidFish,
        confidence: analysis.confidence,
        fish_name: isValidFish ? analysis.fish_name || "" : "",
        category: isValidFish ? analysis.category || "Fresh Fish" : "",
        reason: analysis.reason || "",
        model_used: analysis.model_used || "",
        key_used: analysis.key_used || "",
        drive_status: driveUpload.status,
        drive_folder_path: driveUpload.folder_path || "",
        drive_file_id: driveUpload.file_id || null,
        drive_file_url: driveUpload.file_url || null,
        drive_folder_url: driveUpload.folder_url || null,
        created_at: new Date(),
      });
    } catch (logErr) {
      console.warn("[SellFish Upload Log] MongoDB insert failed:", logErr?.message || logErr);
    }

    return res.json({
      valid: isValidFish,
      ...analysis,
      drive_upload: driveUpload,
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Could not verify photo with Gemini AI.",
    });
  }
});

export default router;
