import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { getDatabase } from "./mongo.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractToken(req, { includeCookie = true } = {}) {
  const auth = req.headers.authorization || req.headers.Authorization || "";
  if (typeof auth === "string") {
    const bearerMatch = auth.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch) {
      const token = bearerMatch[1].trim();
      if (token) return token;
    }
    if (auth.trim() && !auth.includes(" ")) {
      return auth.trim();
    }
  }
  if (includeCookie) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.session) return cookies.session;
  }
  return "";
}

export function validateEmail(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return null;
  }
  return normalized;
}

export function normalizeLanguage(value) {
  const lang = String(value ?? "").trim().toLowerCase();
  return lang === "bn" || lang === "hi" ? lang : "en";
}

export function cleanLocation(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const latVal = raw.lat !== null && raw.lat !== undefined && raw.lat !== "" ? Number(raw.lat) : null;
  const lonVal = raw.lon !== null && raw.lon !== undefined && raw.lon !== "" ? Number(raw.lon) : null;

  const location = {
    area: String(raw.area ?? "").trim().slice(0, 120),
    city: String(raw.city ?? "").trim().slice(0, 120),
    district: String(raw.district ?? "").trim().slice(0, 120),
    state: String(raw.state ?? "").trim().slice(0, 120),
    country: String(raw.country || "India").trim().slice(0, 80),
    pincode: String(raw.pincode ?? "").trim().slice(0, 20),
    display_name: String(raw.display_name ?? "").trim().slice(0, 240),
    lat: Number.isFinite(latVal) ? latVal : null,
    lon: Number.isFinite(lonVal) ? lonVal : null,
    source: raw.source === "gps" ? "gps" : "manual",
  };

  if (
    !location.area &&
    !location.city &&
    !location.district &&
    !location.state &&
    location.lat === null
  ) {
    return null;
  }
  return location;
}

export function publicUser(user) {
  const location = user?.location && typeof user.location === "object" ? cleanLocation(user.location) : null;
  const fullName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
  return {
    id: String(user?._id ?? ""),
    name: fullName,
    email: user?.email || "",
    role: user?.role || "user",
    location,
    language: normalizeLanguage(user?.language),
  };
}

export function tokenUrlSafe(byteLength = 48) {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export async function createSession(user) {
  const db = await getDatabase();
  const token = tokenUrlSafe(48);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.collection("sessions").insertOne({
    user_id: String(user._id),
    token,
    role: user.role || "user",
    expires_at: expiresAt,
  });
  return {
    access_token: token,
    token,
    user: publicUser(user),
    expires_at: expiresAt.toISOString(),
  };
}

export async function findUserById(db, userId, projection = undefined) {
  const opts = projection ? { projection } : undefined;
  let user = null;
  try {
    user = await db.collection("users").findOne({ _id: userId }, opts);
  } catch {
    user = null;
  }
  if (!user && typeof userId === "string" && ObjectId.isValid(userId)) {
    try {
      user = await db.collection("users").findOne({ _id: new ObjectId(userId) }, opts);
    } catch {
      user = null;
    }
  }
  return user;
}

export async function authenticatedUserId(req) {
  const token = extractToken(req, { includeCookie: false });
  if (!token) return null;
  const db = await getDatabase();
  const session = await db.collection("sessions").findOne({
    token,
    expires_at: { $gt: new Date() },
  });
  return session ? String(session.user_id) : null;
}

export async function authenticatedUser(req) {
  const token = extractToken(req, { includeCookie: false });
  if (!token) return null;
  const db = await getDatabase();
  const session = await db.collection("sessions").findOne({
    token,
    expires_at: { $gt: new Date() },
  });
  if (!session) return null;

  const user = await findUserById(db, session.user_id, { password: 0 });
  const name =
    (user?.name || "").trim() ||
    (user?.full_name || "").trim() ||
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
    (user?.email ? String(user.email).split("@")[0] : "") ||
    "Farmer";

  return {
    id: String(session.user_id),
    name,
    email: user?.email ? String(user.email) : "",
  };
}

export function formatDateYYYYMMDD(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toIsoOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  try {
    return new Date(value).toISOString();
  } catch {
    return String(value);
  }
}
