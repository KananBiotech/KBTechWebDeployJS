"""HTTP endpoints for the standalone AI-VoiceAssistantDoctor backend."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone

from bson import ObjectId
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

from genAI import AIVoiceGuideAssistant
from genAI.gemini_voice import configured_gemini_key_entries, get_generation_model
from genAI.tts import get_male_voice, synthesize_male_speech
from .mongo import get_database

_assistant = AIVoiceGuideAssistant()


def favicon(request):
    return HttpResponse(status=204)


def health_check(request):
    if request.method == "HEAD":
        return HttpResponse(status=200)
    return JsonResponse(
        {
            "status": "ok",
            "service": "AI-VoiceAssistantDoctor",
            "company": "Kanan Biotech Private Limited",
            "provider": "gemini",
            "generation_model": get_generation_model(),
            "configured_keys": len(configured_gemini_key_entries()),
            "alerts_configured": bool(
                os.getenv("APP_SCRIPT_URL")
                and os.getenv("APP_SCRIPT_SECRET")
                and os.getenv("ADMIN_EMAIL")
            ),
            "mongodb_configured": bool(os.getenv("MONGODB_URI")),
        }
    )


def _resolve_user(request, body: dict | None = None):
    """Resolve user either from Bearer session token (direct calls) or trusted internal payload."""
    body = body or {}
    db = get_database()

    # Check trusted shared secret when forwarded from the main Backend.
    internal_secret = os.getenv("VOICE_INTERNAL_SECRET", "").strip()
    header_secret = request.headers.get("X-Voice-Service-Secret", "").strip()
    if internal_secret and header_secret == internal_secret and body.get("user_id"):
        return {
            "id": str(body["user_id"]),
            "name": str(body.get("farmer_name") or "Farmer").strip(),
        }, db

    # Otherwise verify the user's Bearer session token directly against MongoDB.
    token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if token:
        now = datetime.now(timezone.utc)
        session = db.sessions.find_one({"token": token, "expires_at": {"$gt": now}})
        if session:
            user_id = session.get("user_id")
            user = None
            try:
                user = db.users.find_one({"_id": user_id}, {"password": 0})
            except Exception:
                pass
            if not user:
                try:
                    user = db.users.find_one({"_id": ObjectId(str(user_id))}, {"password": 0})
                except Exception:
                    pass
            name = (
                (user.get("name") if user else None)
                or (user.get("full_name") if user else None)
                or (user.get("email", "").split("@")[0] if user else None)
                or "Farmer"
            )
            return {"id": str(user_id), "name": str(name).strip()}, db

    # Local dev fallback when VOICE_INTERNAL_SECRET is not set and Backend passes user_id
    if not internal_secret and body.get("user_id"):
        return {
            "id": str(body["user_id"]),
            "name": str(body.get("farmer_name") or "Farmer").strip(),
        }, db

    return None, db


def _resolve_server_url(request) -> str:
    env_url = os.getenv("VOICE_SERVER_URL") or os.getenv("RENDER_EXTERNAL_URL")
    if env_url:
        return env_url.strip()
    try:
        return request.build_absolute_uri("/").rstrip("/")
    except Exception:
        return f"http://127.0.0.1:{os.getenv('PORT', '8002')}"


@csrf_exempt
def voice_ask(request):
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed"}, status=405)
    try:
        data = json.loads(request.body or "{}")
    except ValueError:
        return JsonResponse({"error": "Invalid JSON body."}, status=400)

    question = data.get("question")
    if not isinstance(question, str) or not question.strip():
        return JsonResponse({"error": "Question is required."}, status=400)
    if len(question) > 1500:
        return JsonResponse({"error": "Question must not exceed 1500 characters."}, status=400)

    language = str(data.get("language") or "en").strip().lower()
    if language not in ("en", "bn", "hi"):
        language = "en"

    try:
        user, db = _resolve_user(request, data)
        if not user:
            return JsonResponse({"error": "Authentication required."}, status=401)

        weather_context = data.get("weather") if isinstance(data.get("weather"), dict) else None
        activities_context = data.get("activities") if isinstance(data.get("activities"), list) else None
        history = data.get("history") if isinstance(data.get("history"), list) else []

        # If activities weren't supplied by caller, read today's activities from MongoDB.
        if activities_context is None:
            today_date = datetime.now().strftime("%Y-%m-%d")
            act_docs = list(
                db.farmer_activities.find({"user_id": user["id"], "date": today_date})
                .sort("created_at", -1)
                .limit(12)
            )
            activities_context = [
                {
                    "title": d.get("title", ""),
                    "category": d.get("category", "General"),
                    "scheduled_time": d.get("scheduled_time", ""),
                    "completed": bool(d.get("completed", False)),
                }
                for d in act_docs
            ]

        result = _assistant.answer(
            db=db,
            user_id=user["id"],
            farmer_name=user["name"],
            question=question.strip(),
            language=language,
            weather_context=weather_context,
            activities_context=activities_context,
            history=history[-10:],
            server_url=_resolve_server_url(request),
        )
        result["farmer_name"] = user["name"]
        return JsonResponse(result)
    except RuntimeError as err:
        return JsonResponse({"error": str(err)}, status=502)
    except Exception as err:
        return JsonResponse({"error": f"Voice service error: {err}"}, status=500)


@csrf_exempt
def voice_history(request):
    if request.method not in ("GET", "DELETE"):
        return JsonResponse({"error": "Method not allowed"}, status=405)

    try:
        user_id_param = (request.GET.get("user_id") or "").strip()
        user, db = _resolve_user(request, {"user_id": user_id_param} if user_id_param else {})
        if not user:
            return JsonResponse({"error": "Authentication required."}, status=401)

        if request.method == "DELETE":
            db.voice_qa_memory.delete_many({"user_id": user["id"]})
            return JsonResponse({"status": "cleared"})

        language = (request.GET.get("language") or "all").strip().lower()
        try:
            limit = min(max(int(request.GET.get("limit") or 40), 1), 100)
        except ValueError:
            limit = 40

        query = {"user_id": user["id"]}
        if language in ("en", "bn", "hi"):
            query["language"] = language

        docs = list(db.voice_qa_memory.find(query).sort("updated_at", -1).limit(limit))
        items = [
            {
                "id": str(d["_id"]),
                "question": d.get("question_text", ""),
                "answer": d.get("latest_answer", ""),
                "language": d.get("language", "en"),
                "date": d.get("date", ""),
                "question_type": d.get("question_type", "static"),
                "variation_reason": d.get("variation_reason", ""),
                "variations_count": len(d.get("answer_variations") or []),
                "ask_count": int(d.get("ask_count", 1)),
                "updated_at": d["updated_at"].isoformat() if d.get("updated_at") else None,
            }
            for d in docs
        ]
        return JsonResponse({"items": items})
    except Exception as err:
        return JsonResponse({"error": f"Voice history error: {err}"}, status=500)


@csrf_exempt
def voice_tts(request):
    """Return realistic human male MP3 speech for English, Bengali, or Hindi."""
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed"}, status=405)
    try:
        data = json.loads(request.body or "{}")
    except ValueError:
        return JsonResponse({"error": "Invalid JSON body."}, status=400)

    text = str(data.get("text") or "").strip()
    language = str(data.get("language") or "en").strip().lower()
    if language not in ("en", "bn", "hi"):
        language = "en"
    if not text:
        return JsonResponse({"error": "Text is required."}, status=400)

    try:
        audio_bytes, content_type, voice_name = synthesize_male_speech(text, language)
        response = HttpResponse(audio_bytes, content_type=content_type)
        response["X-TTS-Voice"] = voice_name
        response["Cache-Control"] = "no-store"
        return response
    except ValueError as err:
        return JsonResponse({"error": str(err)}, status=400)
    except Exception as err:
        return JsonResponse({"error": f"Voice synthesis failed ({get_male_voice(language)}): {err}"}, status=502)
