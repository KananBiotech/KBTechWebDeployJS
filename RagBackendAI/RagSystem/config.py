# config.py — Central Configuration
import os
from pathlib import Path

# Base directory for the RagSystem
RAG_BASE_DIR = Path(__file__).resolve().parent

# ── App Info ──────────────────────────────────────────────────
APP_NAME        = "Fish Aquafarming AI"
APP_ICON        = "🐟"
APP_SUBTITLE    = "Expert Guidance on Aquaculture & Fish Farming"
APP_LAYOUT      = "wide"

# ── Sidebar ──────────────────────────────────────────────────
SIDEBAR_DEFAULT = "expanded"
STAGES = {
    "INITIAL"    : "Welcome",
    "QUESTIONING": "Analyzing Needs",
    "DIAGNOSED"  : "Expert Advice",
    "EMERGENCY"  : "Critical Intervention"
}
DIAGNOSIS_TURN_THRESHOLD = 3
CSS_FILE = "ui/style.css"

# ── Gemini Models ─────────────────────────────────────────────
DEFAULT_MODEL = os.getenv("GEMINI_GENERATION_MODEL", "gemini-3.5-flash-lite").strip()
AVAILABLE_MODELS = {
    DEFAULT_MODEL: "Gemini Flash Lite — Fast & Accurate",
    "gemini-2.5-flash-lite": "Gemini 2.5 Flash Lite",
    "gemini-2.5-flash": "Gemini 2.5 Flash",
}

# ── LLM Parameters ────────────────────────────────────────────
MAX_TOKENS = 1200
TEMPERATURE = 0.2

# ── RAG Configuration ─────────────────────────────────────────
# Dataset Paths.  The loader scans every topic folder below DATA_ROOT, so
# FishAquafarming and any additional downloaded knowledge (such as
# BacterialLeafBlight) are indexed together.
DATA_ROOT          = RAG_BASE_DIR / "data"
DATA_DIR           = DATA_ROOT / "FishAquafarming"  # legacy cache location
PDF_DIR            = DATA_ROOT
WEB_LINKS_FILE     = DATA_ROOT

# Public structured company content served by the KBTech website.
COMPANY_WEBSITE_URL = os.getenv(
    "COMPANY_WEBSITE_URL", "https://kbtech-3.onrender.com/"
).strip()

# Storage for User Queries & AI Answers
EXCEL_CACHE_FILE   = DATA_DIR / "ChatHistory_Cache.xlsx"

# Where FAISS index and chunks are saved
VECTOR_STORE_DIR   = RAG_BASE_DIR / "vector_store"
FAISS_INDEX_FILE   = VECTOR_STORE_DIR / "index.faiss"
CHUNKS_FILE        = VECTOR_STORE_DIR / "chunks.pkl"

# Optional MongoDB Atlas vector store. FAISS remains the default when no
# dedicated RAG MongoDB URI is configured.
RAG_MONGODB_URI         = os.getenv("RAG_MONGODB_URI", "").strip()
RAG_MONGODB_DB_NAME     = os.getenv("RAG_MONGODB_DB_NAME", "rag_vectors").strip()
RAG_MONGODB_COLLECTION  = os.getenv("RAG_MONGODB_COLLECTION", "chunks").strip()
RAG_MONGODB_INDEX_NAME  = os.getenv("RAG_MONGODB_INDEX_NAME", "rag_vector_index").strip()
VECTOR_STORE_BACKEND    = "mongodb" if RAG_MONGODB_URI else "faiss"

# Embedding model (Gemini)
EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip()
EMBEDDING_DIMENSIONS = int(os.getenv("GEMINI_EMBEDDING_DIMENSIONS", "768").strip() or "768")

# Chunking settings
CHUNK_SIZE         = 1000
CHUNK_OVERLAP      = 200

# Retrieval settings
TOP_K_RESULTS      = 6
MIN_SIMILARITY     = 0.35
