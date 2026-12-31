import crypto from "node:crypto";
import fs from "node:fs";
import {
  getRagMongoCollectionName,
  getRagMongoIndexName,
  getVectorStoreBackend,
  LOCAL_STORE_FILE,
  MIN_SIMILARITY,
  TOP_K_RESULTS,
  VECTOR_STORE_DIR,
} from "./config.js";
import { normalizeVector } from "./embedder.js";
import { getEmbeddingDimensions } from "./geminiClient.js";
import { getRagDatabase } from "./ragMongo.js";

const CACHE_KEY = "__kbtech_rag_vector_cache__";

function getVectorCache() {
  if (!globalThis[CACHE_KEY]) {
    globalThis[CACHE_KEY] = { generation: null, matrix: null, dims: 0, chunks: null };
  }
  return globalThis[CACHE_KEY];
}

async function mongoCollection() {
  const db = await getRagDatabase();
  return db.collection(getRagMongoCollectionName());
}

async function mongoMetadataCollection() {
  const db = await getRagDatabase();
  return db.collection(`${getRagMongoCollectionName()}_metadata`);
}

function buildNormalizedFlatMatrix(vectors, dims) {
  const matrix = new Float32Array(vectors.length * dims);
  for (let i = 0; i < vectors.length; i += 1) {
    const normalized = normalizeVector(vectors[i]);
    matrix.set(normalized, i * dims);
  }
  return matrix;
}

function searchInMemory(matrix, dims, cachedChunks, queryVec, topK) {
  if (!matrix || !cachedChunks || !cachedChunks.length || !dims) return [];
  if (queryVec.length !== dims) {
    console.warn(`[RAG Retriever] Dimension mismatch during search: matrix=${dims}, query=${queryVec.length}`);
    return [];
  }

  const q = normalizeVector(queryVec);
  const scored = [];
  for (let i = 0; i < cachedChunks.length; i += 1) {
    const offset = i * dims;
    let dot = 0;
    for (let j = 0; j < dims; j += 1) {
      dot += matrix[offset + j] * q[j];
    }
    if (dot >= MIN_SIMILARITY) {
      scored.push({ idx: i, score: dot });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map(({ idx, score }) => ({
    ...cachedChunks[idx],
    score: Math.round(score * 10000) / 10000,
  }));
}

async function loadMongoVectorsIntoCache(collection, generation) {
  const cache = getVectorCache();
  if (cache.generation === generation && cache.matrix && cache.chunks && cache.dims > 0) {
    return cache;
  }

  const vectors = [];
  const cachedChunks = [];
  const cursor = collection.find({ generation }, { projection: { _id: 0, embedding: 1, chunk: 1 } });
  for await (const doc of cursor) {
    if (Array.isArray(doc.embedding) && doc.embedding.length && doc.chunk) {
      vectors.push(doc.embedding);
      cachedChunks.push(doc.chunk);
    }
  }
  if (!vectors.length) return { generation: null, matrix: null, dims: 0, chunks: null };

  const dims = vectors[0].length;
  cache.generation = generation;
  cache.dims = dims;
  cache.matrix = buildNormalizedFlatMatrix(vectors, dims);
  cache.chunks = cachedChunks;
  return cache;
}

export async function indexExists() {
  const expectedDims = getEmbeddingDimensions();

  if (getVectorStoreBackend() === "mongodb") {
    const meta = await (await mongoMetadataCollection()).findOne({ _id: "active" });
    if (!meta) return false;
    if (meta.dimensions !== undefined && meta.dimensions !== null && Number(meta.dimensions) !== expectedDims) {
      console.warn(
        `[RAG Retriever] MongoDB index dimension mismatch: stored=${meta.dimensions}, expected=${expectedDims}.`,
      );
      return false;
    }
    const collection = await mongoCollection();
    const count = await collection.countDocuments({ generation: meta.generation });
    if (count !== meta.count || !meta.count) return false;

    if (meta.dimensions === undefined || meta.dimensions === null) {
      const sample = await collection.findOne(
        { generation: meta.generation },
        { projection: { embedding: 1 } },
      );
      if (Array.isArray(sample?.embedding) && sample.embedding.length !== expectedDims) {
        console.warn(
          `[RAG Retriever] Legacy MongoDB vectors have dim=${sample.embedding.length}, expected ${expectedDims}.`,
        );
        return false;
      }
    }
    return true;
  }

  if (!fs.existsSync(LOCAL_STORE_FILE)) return false;
  try {
    const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, "utf8"));
    return Number(parsed.dimensions) === expectedDims && Array.isArray(parsed.chunks) && parsed.chunks.length > 0;
  } catch {
    return false;
  }
}

export async function buildIndex(chunks, embeddings) {
  if (chunks.length !== embeddings.length) {
    throw new Error(`Chunk/embedding count mismatch: ${chunks.length} chunks, ${embeddings.length} embeddings.`);
  }
  const dims = embeddings[0]?.length || getEmbeddingDimensions();

  if (getVectorStoreBackend() === "mongodb") {
    const collection = await mongoCollection();
    const metadata = await mongoMetadataCollection();
    const generation = crypto.randomBytes(16).toString("hex");

    if (chunks.length) {
      const docs = chunks.map((chunk, idx) => ({
        _id: `${generation}:${idx}`,
        generation,
        embedding: embeddings[idx],
        chunk,
      }));
      // Insert in batches to stay well below Atlas request-size limits.
      const batchSize = 250;
      for (let i = 0; i < docs.length; i += batchSize) {
        await collection.insertMany(docs.slice(i, i + batchSize));
      }
    }

    await metadata.replaceOne(
      { _id: "active" },
      { _id: "active", generation, count: chunks.length, dimensions: dims },
      { upsert: true },
    );

    const active = await metadata.findOne({ _id: "active" });
    if (active && active.generation === generation) {
      await collection.deleteMany({ generation: { $ne: generation } });
      const cache = getVectorCache();
      cache.generation = generation;
      cache.dims = dims;
      cache.matrix = buildNormalizedFlatMatrix(embeddings, dims);
      cache.chunks = chunks;
    }

    console.log(
      `[RAG Retriever] Stored ${chunks.length} vectors (dim=${dims}) in MongoDB collection ${getRagMongoCollectionName()}`,
    );
    return { backend: "mongodb", generation, count: chunks.length, dimensions: dims };
  }

  fs.mkdirSync(VECTOR_STORE_DIR, { recursive: true });
  const payload = { dimensions: dims, count: chunks.length, chunks, embeddings };
  fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(payload), "utf8");
  const cache = getVectorCache();
  cache.generation = "local";
  cache.dims = dims;
  cache.matrix = buildNormalizedFlatMatrix(embeddings, dims);
  cache.chunks = chunks;
  console.log(`[RAG Retriever] Saved local vector store: ${chunks.length} vectors | dim=${dims}`);
  return { backend: "local", count: chunks.length, dimensions: dims };
}

export async function loadIndex() {
  if (getVectorStoreBackend() === "mongodb") {
    const metadata = await (await mongoMetadataCollection()).findOne({ _id: "active" });
    if (!metadata) return { index: null, chunks: null };

    const generation = metadata.generation;
    const collection = await mongoCollection();
    const count = await collection.countDocuments({ generation });
    if (count !== metadata.count) {
      throw new Error(
        `MongoDB vector-store data is incomplete: expected ${metadata.count} chunks, found ${count}.`,
      );
    }

    const chunks = await collection
      .find({ generation }, { projection: { _id: 0, chunk: 1 } })
      .map((doc) => doc.chunk)
      .toArray();
    console.log(`[RAG Retriever] Ready with ${chunks.length} vectors from MongoDB`);
    return { index: { backend: "mongodb", generation, count, dimensions: metadata.dimensions }, chunks };
  }

  if (!fs.existsSync(LOCAL_STORE_FILE)) return { index: null, chunks: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, "utf8"));
    const cache = getVectorCache();
    cache.generation = "local";
    cache.dims = Number(parsed.dimensions);
    cache.matrix = buildNormalizedFlatMatrix(parsed.embeddings, cache.dims);
    cache.chunks = parsed.chunks;
    console.log(`[RAG Retriever] Loaded local index: ${parsed.chunks.length} vectors`);
    return { index: { backend: "local", count: parsed.chunks.length, dimensions: cache.dims }, chunks: parsed.chunks };
  } catch (err) {
    console.warn(`[RAG Retriever] Load error: ${err.message}`);
    return { index: null, chunks: null };
  }
}

export async function searchVectors(index, chunks, queryVec, topK = TOP_K_RESULTS) {
  if (!index) return [];

  if (getVectorStoreBackend() === "mongodb") {
    const metadata = await (await mongoMetadataCollection()).findOne({ _id: "active" });
    if (!metadata) return [];

    const collection = await mongoCollection();
    const pipeline = [
      {
        $vectorSearch: {
          index: getRagMongoIndexName(),
          path: "embedding",
          queryVector: Array.from(queryVec),
          numCandidates: Math.max(topK * 20, topK),
          limit: topK,
          filter: { generation: metadata.generation },
        },
      },
      { $project: { chunk: 1, score: { $meta: "vectorSearchScore" } } },
    ];

    const results = [];
    let vectorSearchFailed = false;
    try {
      const docs = await collection.aggregate(pipeline).toArray();
      for (const doc of docs) {
        const score = Number(doc.score || 0);
        if (score < MIN_SIMILARITY) continue;
        results.push({ ...doc.chunk, score: Math.round(score * 10000) / 10000 });
      }
    } catch (err) {
      vectorSearchFailed = true;
      console.warn(
        `[RAG Retriever] Atlas $vectorSearch unavailable (${err.message}); using exact cosine similarity fallback.`,
      );
    }

    if (vectorSearchFailed || !results.length) {
      const cached = await loadMongoVectorsIntoCache(collection, metadata.generation);
      const fallback = searchInMemory(cached.matrix, cached.dims, cached.chunks, queryVec, topK);
      if (fallback.length) return fallback;
    }
    return results;
  }

  const cache = getVectorCache();
  return searchInMemory(cache.matrix, cache.dims, cache.chunks || chunks, queryVec, topK);
}
