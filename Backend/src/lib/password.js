import crypto from "node:crypto";

const DEFAULT_ITERATIONS = 600000;
const SALT_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function generateSalt(length = 22) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += SALT_CHARS[bytes[i] % SALT_CHARS.length];
  }
  return out;
}

/**
 * Generates a Django-compatible PBKDF2-SHA256 password hash:
 * `pbkdf2_sha256$<iterations>$<salt>$<base64_hash>`
 * Existing Python/Django users and new JS users stay 100% interoperable.
 */
export function makePassword(password, iterations = DEFAULT_ITERATIONS) {
  const raw = String(password ?? "");
  const salt = generateSalt(22);
  const derived = crypto.pbkdf2Sync(raw, salt, iterations, 32, "sha256").toString("base64");
  return `pbkdf2_sha256$${iterations}$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a Django-style PBKDF2 hash.
 */
export function checkPassword(password, encoded) {
  if (!encoded || typeof encoded !== "string") return false;
  const parts = encoded.split("$");
  if (parts.length !== 4) return false;

  const [algorithm, iterStr, salt, expectedHash] = parts;
  const iterations = Number.parseInt(iterStr, 10);
  if (!Number.isFinite(iterations) || iterations <= 0 || !salt || !expectedHash) {
    return false;
  }

  let digest = null;
  let keylen = 32;
  if (algorithm === "pbkdf2_sha256") {
    digest = "sha256";
    keylen = 32;
  } else if (algorithm === "pbkdf2_sha1") {
    digest = "sha1";
    keylen = 20;
  } else {
    return false;
  }

  try {
    const computed = crypto.pbkdf2Sync(String(password ?? ""), salt, iterations, keylen, digest);
    const expected = Buffer.from(expectedHash, "base64");
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}
