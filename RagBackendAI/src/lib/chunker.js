import { CHUNK_OVERLAP, CHUNK_SIZE } from "../config.js";

function splitText(text, size, overlap) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = start + size;
    chunks.push(text.slice(start, end));
    if (end >= text.length) break;
    start = end - overlap;
  }
  return chunks;
}

export function chunkPages(pages, { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP } = {}) {
  const chunks = [];
  let chunkId = 0;

  for (const pageData of pages || []) {
    const pageNum = pageData.page;
    const text = String(pageData.text || "");
    const source = pageData.source || "Unknown";

    for (const chunkText of splitText(text, size, overlap)) {
      const trimmed = chunkText.trim();
      if (trimmed.length < 30) continue;
      chunks.push({
        chunk_id: chunkId,
        page: pageNum,
        text: trimmed,
        source,
      });
      chunkId += 1;
    }
  }

  console.log(`[RAG Chunker] Created ${chunks.length} chunks from ${(pages || []).length} source items`);
  return chunks;
}
