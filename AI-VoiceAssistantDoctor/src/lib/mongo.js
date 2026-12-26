import { MongoClient } from "mongodb";

const CACHE_KEY = "__kbtech_voice_mongo__";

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

export async function getDatabase() {
  const cache = getCache();
  if (cache.db) return cache.db;

  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured in AI-VoiceAssistantDoctor/.env");
  }

  if (!cache.promise) {
    cache.promise = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 6000,
        maxPoolSize: 10,
      });
      await client.connect();
      const dbName = resolveDbNameFromUri(uri, String(process.env.MONGODB_DB_NAME || "KBTeck").trim());
      const db = client.db(dbName);
      if (!cache.indexed) {
        await Promise.allSettled([
          db.collection("voice_qa_memory").createIndex(
            { user_id: 1, question_key: 1, date: 1, language: 1 },
            { unique: true },
          ),
          db.collection("voice_qa_memory").createIndex({ question_key: 1, language: 1, date: -1 }),
          db.collection("sessions").createIndex({ token: 1 }, { unique: true }),
        ]);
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
