import os
import sys
import json
from datetime import datetime, timezone
from functools import lru_cache
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from pymongo import MongoClient

# Add RagSystem to path
RAG_SYSTEM_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'RagSystem')
if RAG_SYSTEM_PATH not in sys.path:
    sys.path.append(RAG_SYSTEM_PATH)

from RagSystem.rag.pipeline import RAGPipeline
from RagSystem.gemini_client import (
    configured_gemini_key_entries,
    get_embedding_dimensions,
    get_embedding_model,
    get_generation_model,
)
from RagSystem.llm import get_response_with_failover
from RagSystem.prompt_builder import (
    COMPANY_SYSTEM_PROMPT,
    GENERAL_SYSTEM_PROMPT,
    SYSTEM_PROMPT,
)

# Global Pipeline Instance (Lazy Loading)
_pipeline = None


def health_check(request):
    """Small, dependency-free endpoint for Render's health checks."""
    return JsonResponse({'status': 'ok'})


@lru_cache(maxsize=1)
def get_mongo_database():
    uri = os.getenv('MONGODB_URI') or os.getenv('MONGO_URI') or os.getenv('MongoURI')
    if not uri:
        return None
    client = MongoClient(uri, serverSelectionTimeoutMS=5000)
    database = client.get_default_database(default=os.getenv('MONGODB_DB_NAME', 'kbtech'))
    database.ai_requests.create_index([('user_id', 1), ('created_at', -1)])
    return database


def get_rag_resources():
    global _pipeline
    if _pipeline is None:
        _pipeline = RAGPipeline()
        _pipeline.initialize()
    return _pipeline


def configured_gemini_keys():
    """Return up to 4 configured Gemini API keys in priority order."""
    return configured_gemini_key_entries()


def _resolve_server_url(request) -> str:
    env_url = (
        os.getenv('RAG_SERVER_URL')
        or os.getenv('SERVER_URL')
        or os.getenv('RENDER_EXTERNAL_URL')
    )
    if env_url:
        return env_url.strip()
    try:
        return request.build_absolute_uri('/').rstrip('/')
    except Exception:
        return os.getenv('COMPANY_WEBSITE_URL', 'https://kbtech-3.onrender.com/').strip()


@csrf_exempt
def chat_with_rag(request):
    """
    Endpoint for Gemini RAG-powered chat.
    Expects POST JSON: { "message": "...", "history": [], "answer_mode": "company|aquaculture|general" }
    """
    if request.method != 'POST':
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    try:
        data = json.loads(request.body or '{}')
        user_message = data.get('message')
        history = data.get('history', [])
        user_id = data.get('user_id')
        answer_mode = data.get('answer_mode', 'general')

        if not user_message:
            return JsonResponse({'error': 'Message is required'}, status=400)
        if answer_mode not in ('aquaculture', 'company', 'general'):
            return JsonResponse({'error': 'Invalid answer mode'}, status=400)

        api_keys = configured_gemini_keys()
        if not api_keys:
            return JsonResponse(
                {'error': 'Gemini API key is not configured. Check your .env file.'},
                status=500,
            )

        server_url = _resolve_server_url(request)

        # 1. Retrieve Context (gracefully proceed even if vector store is warming/rebuilding)
        rag_results = []
        try:
            pipeline = get_rag_resources()
            if pipeline.is_ready():
                rag_results = pipeline.query(user_message)
        except Exception as retrieval_err:
            print(f"[RAG API] Retrieval warning: {retrieval_err}")

        # 2. Choose prompt mode
        if answer_mode == 'company':
            system_prompt = COMPANY_SYSTEM_PROMPT
        elif answer_mode == 'aquaculture':
            system_prompt = SYSTEM_PROMPT
        else:
            system_prompt = GENERAL_SYSTEM_PROMPT

        language = str(data.get('language') or 'en').strip().lower()
        if language == 'bn':
            system_prompt += "\n\nIMPORTANT: The user selected Bengali. Reply ENTIRELY in natural Bengali (বাংলা script)."
        elif language == 'hi':
            system_prompt += "\n\nIMPORTANT: The user selected Hindi. Reply ENTIRELY in natural Hindi (हिन्दी script)."

        # 3. Get Gemini LLM Response with 4-key failover & admin alert emails
        conversation = list(history or []) + [{"role": "user", "content": user_message}]
        reply, error = get_response_with_failover(
            api_keys=api_keys,
            conversation=conversation,
            rag_results=rag_results,
            system_prompt=system_prompt,
            server_url=server_url,
        )

        if error:
            return JsonResponse({'error': error}, status=500)

        # Keep a compact audit record for authenticated RAG requests.
        if user_id:
            try:
                database = get_mongo_database()
                if database is not None:
                    database.ai_requests.insert_one({
                        'user_id': str(user_id),
                        'question': user_message,
                        'response': reply,
                        'model': get_generation_model(),
                        'created_at': datetime.now(timezone.utc),
                    })
            except Exception:
                pass

        return JsonResponse({
            'reply': reply,
            'rag_results': rag_results,
            'model': get_generation_model(),
        })

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)


@csrf_exempt
def get_rag_status(request):
    """Returns the status of the Gemini RAG Pipeline."""
    pipeline = get_rag_resources()
    return JsonResponse({
        'ready': pipeline.is_ready(),
        'chunks': pipeline.total_chunks,
        'status': pipeline.status_msg,
        'provider': 'gemini',
        'generation_model': get_generation_model(),
        'embedding_model': get_embedding_model(),
        'embedding_dimensions': get_embedding_dimensions(),
        'configured_keys': len(configured_gemini_keys()),
    })
