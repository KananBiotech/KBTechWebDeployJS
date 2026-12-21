# rag/embedder.py — Gemini Embedding Generator
# ─────────────────────────────────────────────────────────────
import numpy as np

from ..gemini_client import (
    embed_texts,
    get_embedding_dimensions,
    get_embedding_model,
)


def _normalize(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    return matrix / np.maximum(norms, 1e-10)


def embed_chunks(chunks: list, server_url: str = "") -> np.ndarray:
    """Embed document chunks with Gemini `gemini-embedding-001` (768-dim default)."""
    texts = [c["text"] for c in chunks]
    model = get_embedding_model()
    dim = get_embedding_dimensions()
    print(f"[RAG Embedder] Embedding {len(texts)} chunks with {model} ({dim} dims)...")
    raw_vectors = embed_texts(
        texts,
        task_type="RETRIEVAL_DOCUMENT",
        model=model,
        output_dimensionality=dim,
        server_url=server_url,
    )
    embeddings = np.array(raw_vectors, dtype=np.float32)
    return _normalize(embeddings)


def embed_query(query: str, server_url: str = "") -> np.ndarray:
    """Embed a user query with Gemini `gemini-embedding-001` (768-dim default)."""
    model = get_embedding_model()
    dim = get_embedding_dimensions()
    raw_vectors = embed_texts(
        [query],
        task_type="RETRIEVAL_QUERY",
        model=model,
        output_dimensionality=dim,
        server_url=server_url,
    )
    vec = np.array(raw_vectors, dtype=np.float32)
    return _normalize(vec)
