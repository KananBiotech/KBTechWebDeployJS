import { MongoClient } from "mongodb";

const CACHE_KEY = "__kbtech_backend_mongo__";

function getCache() {
  if (!globalThis[CACHE_KEY]) {
    globalThis[CACHE_KEY] = { client: null, db: null, promise: null, indexed: false };
  }
  return globalThis[CACHE_KEY];
}

function resolveDbNameFromUri(uri, fallback) {
  try {
    const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//, "");
    const slashIdx = withoutScheme.indexOf("/");
    if (slashIdx === -1) return fallback;
    const afterSlash = withoutScheme.slice(slashIdx + 1);
    const dbPart = afterSlash.split("?")[0].trim();
    return dbPart || fallback;
  } catch {
    return fallback;
  }
}

async function ensureIndexes(db) {
  await Promise.allSettled([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ token: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("chat_messages").createIndex({ user_id: 1, created_at: -1 }),
    db.collection("ai_requests").createIndex({ user_id: 1, created_at: -1 }),
    db.collection("seasonal_disease_advice").createIndex({ date: 1, season: 1 }, { unique: true }),
    db.collection("email_otps").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("password_resets").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("farmer_activities").createIndex({ user_id: 1, date: -1, created_at: -1 }),
    db.collection("voice_qa_memory").createIndex(
      { user_id: 1, question_key: 1, date: 1, language: 1 },
      { unique: true },
    ),
    db.collection("voice_qa_memory").createIndex({ question_key: 1, language: 1, date: -1 }),
    db.collection("community_listings").createIndex({ status: 1, created_at: -1 }),
    db.collection("community_listings").createIndex({ seller_id: 1, created_at: -1 }),
    db.collection("community_listings").createIndex({ category: 1, price: 1 }),
    db.collection("community_orders").createIndex({ buyer_id: 1, created_at: -1 }),
    db.collection("community_orders").createIndex({ seller_id: 1, created_at: -1 }),
    db.collection("push_subscriptions").createIndex({ user_id: 1 }),
    db.collection("push_subscriptions").createIndex({ updated_at: -1 }),
  ]);
}

export async function getDatabase() {
  const cache = getCache();
  if (cache.db) return cache.db;

  const uri = (
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.MongoURI ||
    ""
  ).trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured in Backend/.env");
  }

  if (!cache.promise) {
    cache.promise = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      });
      await client.connect();
      const dbName = resolveDbNameFromUri(uri, (process.env.MONGODB_DB_NAME || "kbtech").trim());
      const db = client.db(dbName);
      if (!cache.indexed) {
        await ensureIndexes(db);
        cache.indexed = true;
      }
      cache.client = client;
      cache.db = db;
      return db;
    })();
  }

  try {
    return await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}

export function mongoErrorMessage(error) {
  if (!error) return "Unknown database error.";
  const name = error.name || "";
  if (
    name.startsWith("Mongo") ||
    name === "BSONError" ||
    /topology|server selection|ECONNREFUSED|MONGODB_URI/i.test(error.message || "")
  ) {
    return "MongoDB is unavailable. Check MONGODB_URI and network access.";
  }
  return error.message || String(error);
}
