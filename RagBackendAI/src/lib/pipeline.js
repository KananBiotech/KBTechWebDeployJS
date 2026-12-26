import { DATA_ROOT, getVectorStoreBackend, TOP_K_RESULTS } from "../config.js";
import { chunkPages } from "./chunker.js";
import { embedChunks, embedQuery } from "./embedder.js";
import { loadDataset } from "./loader.js";
import { buildIndex, indexExists, loadIndex, searchVectors } from "./retriever.js";

export class RAGPipeline {
  constructor() {
    this.index = null;
    this.chunks = null;
    this.ready = false;
    this.statusMsg = "Not initialized";
    this.totalChunks = 0;
  }

  async initialize({ forceRebuild = false } = {}) {
    const backend = getVectorStoreBackend();
    if (!forceRebuild) {
      try {
        if (await indexExists()) {
          const loaded = await loadIndex();
          if (loaded.index) {
            this.index = loaded.index;
            this.chunks = loaded.chunks || [];
            this.ready = true;
            this.totalChunks = this.chunks.length;
            const sourceLabel = backend === "mongodb" ? "MongoDB" : "local cache";
            this.statusMsg = `✅ Dataset loaded from ${sourceLabel} — ${this.totalChunks} knowledge chunks ready`;
            return {
              success: true,
              message: this.statusMsg,
              chunks: this.totalChunks,
              source: backend === "mongodb" ? "mongodb" : "cache",
            };
          }
        }
      } catch (err) {
        this.statusMsg = `❌ RAG load error: ${err.message}`;
        return { success: false, message: this.statusMsg, chunks: 0, source: "error" };
      }
    }

    try {
      console.log("[RAG Pipeline] Building index from dataset...");
      const pages = await loadDataset(DATA_ROOT, DATA_ROOT);
      if (!pages.length) {
        throw new Error(`No data found in ${DATA_ROOT}`);
      }
      const chunks = chunkPages(pages);
      if (!chunks.length) {
        throw new Error("No chunks created from dataset.");
      }
      const embeddings = await embedChunks(chunks);
      this.index = await buildIndex(chunks, embeddings);
      this.chunks = chunks;
      this.ready = true;
      this.totalChunks = chunks.length;
      this.statusMsg = `✅ Dataset indexed — ${this.totalChunks} chunks from ${pages.length} source items`;
      return {
        success: true,
        message: this.statusMsg,
        chunks: this.totalChunks,
        source: "build",
      };
    } catch (err) {
      this.statusMsg = `❌ RAG build error: ${err.message}`;
      return { success: false, message: this.statusMsg, chunks: 0, source: "error" };
    }
  }

  async query(queryText, topK = TOP_K_RESULTS) {
    if (!this.ready) return [];
    const queryVec = await embedQuery(queryText);
    return searchVectors(this.index, this.chunks, queryVec, topK);
  }

  isReady() {
    return this.ready;
  }
}
