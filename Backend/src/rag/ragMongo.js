import { MongoClient } from "mongodb";
import { getDatabase } from "../lib/mongo.js";
import { getRagMongoDbName, getRagMongoUri } from "./config.js";

const CACHE_KEY = "__kbtech_rag_mongo__";

function getCache() {
  if (!globalThis[CACHE_KEY]) {
    globalThis[CACHE_KEY] = {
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
  const uri = (
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.MongoURI ||
    ""
  ).trim();
  if (!uri) return null;
  return getDatabase();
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
