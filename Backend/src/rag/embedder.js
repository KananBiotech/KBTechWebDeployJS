import { embedTexts, getEmbeddingDimensions, getEmbeddingModel } from "./geminiClient.js";

export function normalizeVector(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  const inv = norm > 1e-10 ? 1 / norm : 0;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i += 1) {
    out[i] = vec[i] * inv;
  }
  return out;
}

export async function embedChunks(chunks, serverUrl = "") {
  const texts = chunks.map((c) => c.text);
  const model = getEmbeddingModel();
  const dim = getEmbeddingDimensions();
  console.log(`[RAG Embedder] Embedding ${texts.length} chunks with ${model} (${dim} dims)...`);
  const rawVectors = await embedTexts(texts, {
    taskType: "RETRIEVAL_DOCUMENT",
    model,
    outputDimensionality: dim,
    serverUrl,
  });
  return rawVectors.map((v) => Array.from(normalizeVector(v)));
}

export async function embedQuery(query, serverUrl = "") {
  const model = getEmbeddingModel();
  const dim = getEmbeddingDimensions();
  const rawVectors = await embedTexts([query], {
    taskType: "RETRIEVAL_QUERY",
    model,
    outputDimensionality: dim,
    serverUrl,
  });
  return normalizeVector(rawVectors[0]);
}
