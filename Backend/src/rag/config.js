import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Backend root directory (src/rag/config.js -> Backend/)
export const SERVICE_ROOT = path.resolve(__dirname, "..", "..");
export const RAG_SYSTEM_DIR = path.join(SERVICE_ROOT, "RagSystem");
export const DATA_ROOT = path.join(RAG_SYSTEM_DIR, "data");
export const VECTOR_STORE_DIR = path.join(RAG_SYSTEM_DIR, "vector_store");
export const LOCAL_STORE_FILE = path.join(VECTOR_STORE_DIR, "vector_store.json");

export const LOCAL_COMPANY_KNOWLEDGE_FILE = path.resolve(
  SERVICE_ROOT,
  "..",
  "Frontend",
  "public",
  "company-knowledge.json",
);

export const MAX_TOKENS = 1200;
export const TEMPERATURE = 0.2;
export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 200;
export const TOP_K_RESULTS = 6;
export const MIN_SIMILARITY = 0.35;

export function getCompanyWebsiteUrl() {
  return (process.env.COMPANY_WEBSITE_URL || "https://kbtech-3.onrender.com/").trim();
}

export function getRagMongoUri() {
  return (process.env.RAG_MONGODB_URI || "").trim();
}

export function getRagMongoDbName() {
  return (process.env.RAG_MONGODB_DB_NAME || "rag_vectors").trim();
}

export function getRagMongoCollectionName() {
  return (process.env.RAG_MONGODB_COLLECTION || "chunks").trim();
}

export function getRagMongoIndexName() {
  return (process.env.RAG_MONGODB_INDEX_NAME || "rag_vector_index").trim();
}

export function getVectorStoreBackend() {
  return getRagMongoUri() ? "mongodb" : "local";
}
