import { MongoClient } from "mongodb";
import { getRagMongoDbName, getRagMongoUri } from "../config.js";

const CACHE_KEY = "__kbtech_rag_mongo__";

function getCache() {
  if (!globalThis[CACHE_KEY]) {
    globalThis[CACHE_KEY] = {
      appDb: null,
      appPromise: null,
      appIndexed: false,
      ragDb: null,
      ragPromise: null,
    };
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

export async function getAppDatabase() {
  const cache = getCache();
  if (cache.appDb) return cache.appDb;

  const uri = (
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.MongoURI ||
    ""
  ).trim();
  if (!uri) return null;

  if (!cache.appPromise) {
    cache.appPromise = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 5,
      });
      await client.connect();
      const dbName = resolveDbNameFromUri(uri, (process.env.MONGODB_DB_NAME || "kbtech").trim());
      const db = client.db(dbName);
      if (!cache.appIndexed) {
        await db.collection("ai_requests").createIndex({ user_id: 1, created_at: -1 }).catch(() => {});
        cache.appIndexed = true;
      }
      cache.appDb = db;
      return db;
    })();
  }

  try {
    return await cache.appPromise;
  } catch (err) {
    cache.appPromise = null;
    throw err;
  }
}

export async function getRagDatabase() {
  const cache = getCache();
  if (cache.ragDb) return cache.ragDb;

  const uri = getRagMongoUri();
  if (!uri) {
    throw new Error("RAG_MONGODB_URI is not configured.");
  }

  if (!cache.ragPromise) {
    cache.ragPromise = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 5,
      });
      await client.connect();
      const dbName = resolveDbNameFromUri(uri, getRagMongoDbName());
      const db = client.db(dbName);
      cache.ragDb = db;
      return db;
    })();
  }

  try {
    return await cache.ragPromise;
  } catch (err) {
    cache.ragPromise = null;
    throw err;
  }
}
