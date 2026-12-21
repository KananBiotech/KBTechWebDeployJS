"""Build the RAG vector index using Gemini embeddings (`gemini-embedding-001`, 768 dims).

Keeping this work out of a web request prevents Gunicorn from timing out on
the first chat request after each deploy.
"""
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env", override=False)

from RagSystem.rag.pipeline import RAGPipeline


def main():
    result = RAGPipeline().initialize(force_rebuild=True)
    if not result['success']:
        raise SystemExit(result['message'])
    print(result['message'])


if __name__ == '__main__':
    main()
