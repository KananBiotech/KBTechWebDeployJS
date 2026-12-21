import hashlib
import json
import os
import re
from datetime import datetime, timedelta
from threading import Lock

import requests
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny

from .mongo import get_database, mongo_error_message

# Get RAG Backend URL from environment, default to localhost for dev
RAG_BACKEND_URL = os.getenv('RAG_BACKEND_URL', 'http://localhost:8001').rstrip('/')
GUEST_QUESTION_LIMIT = int(os.getenv('GUEST_CHAT_LIMIT', '5') or '5')

# In-memory safety fallback when MongoDB is temporarily unavailable (e.g., local tests).
_guest_memory_lock = Lock()
_guest_memory_usage = {}

FISH_TOPIC_WORDS = {
    'fish', 'fishing', 'aquaculture', 'aqua farm', 'aquafarm', 'farm',
    'farming', 'pond', 'disease', 'diseases', 'treatment', 'symptom',
    'symptoms', 'feed', 'feeding', 'water quality', 'ph', 'ammonia',
    'biofloc', 'fingerling', 'hatchery', 'tilapia', 'carp', 'catfish',
    'shrimp', 'rohu', 'catla', 'mrigal', 'pangasius', 'mortality',
    'oxygen', 'aeration', 'ras', 'fcr', 'ich', 'fin rot', 'eus',
}

COMPANY_TOPIC_WORDS = {
    'kbtech', 'kanan', 'biotech', 'kanan biotech', 'private limited', 'pvt',
    'company', 'company profile', 'director', 'directors', 'founder',
    'founders', 'founded', 'founding', 'leadership', 'mission', 'history',
    'business', 'services', 'service', 'team', 'website', 'websites', 'page',
    'pages', 'contact', 'workspace', 'account', 'sign in', 'sign up', 'login', 'register',
    'forgot password', 'reset password', 'otp', 'faq', 'faqs', 'email',
    'medicine manufacturing', 'fish doctor', 'fish doctors', 'doctor', 'doctors',
    'arindam', 'suchandra', 'mondal', 'arpan', 'kaushik', 'lokenath', 'sayan',
    'partnership', 'collaboration', 'feedback',
}

WEBSITE_OVERVIEW = (
    "KBTech (full name: Kanan Biotech Private Limited) is an aquafarming and aquascience company "
    "established in 2021 by Arindam Mondal and led by directors Arindam Mondal and Suchandra Mondal. "
    "The company supports fish farmers with research, practical aquaculture knowledge, fish-health guidance, "
    "digital tools (web development, server management, AI/ML), and medicine-manufacturing initiatives for the sector.\n\n"
    "Website pages:\n"
    "• Home (/): Overview of KBTech (Kanan Biotech Private Limited) and its aquaculture mission.\n"
    "• About (/about): Company history, mission, directors (Arindam Mondal & Suchandra Mondal) and tech team.\n"
    "• FAQs (/faqs): Common questions about KBTech, fish doctors, services, team and account access.\n"
    "• Contact (/contact): Send questions, fish-health requests, partnerships (24-hour call back with phone number) or feedback. Email: info@kananbiotech.com.\n"
    "• Sign in (/login), Create account (/register) & Forgot password (/forgot-password): Account access with 6-digit email OTP verification.\n"
    "• Workspace (/workspace): Signed-in area for aquaculture support tools and unlimited AI chat."
)

GUEST_LIMIT_MESSAGE = (
    "You have used all 5 free questions. Please create an account or sign in first — "
    "after that, you can continue asking me unlimited questions about KBTech "
    "(Kanan Biotech Private Limited) and fish farming."
)

FISH_DOCTOR_REPLY = (
    "Yes. KBTech (Kanan Biotech Private Limited) has fish doctors and fish-health experts available "
    "to guide farmers on fish-health concerns and aquafarm management. To request direct "
    "help, sign in and submit the Contact Us form with a valid email address and a "
    "description of the concern (you can also mention Arindam Mondal); the website lists info@kananbiotech.com. "
    "The assistant provides general information only and cannot diagnose individual fish or prescribe treatment."
)

FISH_HEALTH_PERSONAL_WORDS = {
    'cure', 'diagnose', 'diagnosis', 'disease', 'diseases', 'dose', 'dosage',
    'ill', 'medicine', 'medicines', 'my', 'sick', 'symptom', 'symptoms',
    'treat', 'treatment',
}
FISH_DOCTOR_SERVICE_WORDS = {
    'available', 'availability', 'avilable', 'company', 'contact', 'exist',
    'exists', 'guide', 'guidance', 'have', 'help', 'kbtech', 'offer',
    'offers', 'provide', 'service', 'services',
}


def contains_topic(text, topics):
    return any(
        re.search(rf'(?<!\w){re.escape(topic)}(?!\w)', text, re.IGNORECASE)
        for topic in topics
    )


def mentions_fish_health_professional(message):
    words = set(re.findall(r"[a-z0-9]+", message.casefold()))
    return (
        "fish" in words
        and bool(words & {"doctor", "doctors", "vet", "vets", "veterinarian", "veterinarians"})
    ) or (
        "fish" in words
        and "health" in words
        and bool(words & {"expert", "experts", "specialist", "specialists"})
    ) or (
        "aquatic" in words
        and bool(words & {"vet", "vets", "veterinarian", "veterinarians"})
    )


def is_fish_doctor_service_question(message):
    words = set(re.findall(r"[a-z0-9]+", message.casefold()))
    if not mentions_fish_health_professional(message) or words & FISH_HEALTH_PERSONAL_WORDS:
        return False
    return len(words) <= 4 or bool(words & FISH_DOCTOR_SERVICE_WORDS)


def is_company_question(message):
    if mentions_fish_health_professional(message):
        return is_fish_doctor_service_question(message)
    return contains_topic(message, COMPANY_TOPIC_WORDS)


def is_fish_question(message):
    return contains_topic(message, FISH_TOPIC_WORDS)


def resolve_answer_mode(message):
    if is_company_question(message) and not is_fish_question(message):
        return 'company'
    if is_fish_question(message) and not is_company_question(message):
        return 'aquaculture'
    return 'general'


def public_company_reply(message):
    """Fallback response if RAG backend is temporarily unavailable."""
    return (
        WEBSITE_OVERVIEW
        + "\n\nFor direct fish-health guidance or partnerships, please sign in and use the Contact Us page "
        "or email info@kananbiotech.com."
    )


def _client_ip(request):
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR', 'unknown').strip() or 'unknown'


def _guest_tracker_key(request):
    raw_guest_id = str(request.data.get('guest_id') or '').strip()[:120]
    ip = _client_ip(request)
    if raw_guest_id:
        safe_id = re.sub(r'[^a-zA-Z0-9_-]', '', raw_guest_id)
        if safe_id:
            return f"gid:{safe_id}"
    ip_hash = hashlib.sha256(ip.encode('utf-8')).hexdigest()[:24]
    return f"ip:{ip_hash}"


def get_guest_question_count(tracker_key):
    try:
        doc = get_database().guest_chat_usage.find_one({'_id': tracker_key})
        return int(doc.get('count', 0)) if doc else 0
    except Exception:
        with _guest_memory_lock:
            return int(_guest_memory_usage.get(tracker_key, 0))


def consume_guest_question(tracker_key):
    """Atomically increment guest usage up to GUEST_QUESTION_LIMIT.

    Returns (allowed, count_after).
    """
    now = timezone.now()
    expires_at = now + timedelta(days=30)
    try:
        collection = get_database().guest_chat_usage
        doc = collection.find_one({'_id': tracker_key})
        current = int(doc.get('count', 0)) if doc else 0
        if current >= GUEST_QUESTION_LIMIT:
            return False, current

        collection.update_one(
            {'_id': tracker_key},
            {
                '$inc': {'count': 1},
                '$set': {'updated_at': now, 'expires_at': expires_at},
                '$setOnInsert': {'created_at': now},
            },
            upsert=True,
        )
        return True, current + 1
    except Exception:
        with _guest_memory_lock:
            current = int(_guest_memory_usage.get(tracker_key, 0))
            if current >= GUEST_QUESTION_LIMIT:
                return False, current
            _guest_memory_usage[tracker_key] = current + 1
            return True, current + 1


def guest_quota_payload(used_count):
    return {
        'guest_questions_used': used_count,
        'guest_questions_limit': GUEST_QUESTION_LIMIT,
        'remaining_questions': max(0, GUEST_QUESTION_LIMIT - used_count),
    }


def authenticated_user_id(request):
    """Use the session identity, never a browser-supplied user_id, for storage."""
    token = request.headers.get('Authorization', '').removeprefix('Bearer ').strip()
    if not token:
        return None
    session = get_database().sessions.find_one({'token': token, 'expires_at': {'$gt': timezone.now()}})
    return str(session['user_id']) if session else None


def store_chat_turn(user_id, user_message, reply):
    if not user_id:
        return
    try:
        now = timezone.now()
        get_database().chat_messages.insert_many([
            {'user_id': str(user_id), 'role': 'user', 'content': user_message, 'created_at': now},
            {'user_id': str(user_id), 'role': 'assistant', 'content': reply, 'created_at': now},
        ])
    except Exception:
        pass


def get_current_season():
    month = datetime.now().month
    if 3 <= month <= 6:
        return "Summer"
    elif 7 <= month <= 10:
        return "Monsoon"
    else:
        return "Winter"


def forward_chat_to_rag(user_message, history, user_id, answer_mode, access, extra_payload=None, language='en'):
    response = requests.post(
        f"{RAG_BACKEND_URL}/api/chat/",
        json={
            'message': user_message,
            'history': history,
            'user_id': user_id,
            'answer_mode': answer_mode,
            'language': language,
        },
        timeout=45,
    )
    if response.status_code != 200:
        return JsonResponse(
            {'error': 'The AI assistant is temporarily unavailable. Please try again shortly.'},
            status=response.status_code,
        )

    payload = response.json()
    payload['access'] = access
    if extra_payload:
        payload.update(extra_payload)
    store_chat_turn(user_id, user_message, payload.get('reply', ''))
    return JsonResponse(payload)


@csrf_exempt
@api_view(['POST'])
@permission_classes([AllowAny])
def ai_chat_proxy(request):
    """
    Proxies chat requests from Frontend -> Main Backend -> Gemini RAG Backend.
    Guests (not signed in) may ask up to 5 free questions; after 5 questions they
    are prompted to create an account or sign in before asking more.
    """
    try:
        user_message = request.data.get('message')
        history = request.data.get('history', [])
        user_id = authenticated_user_id(request)

        if not isinstance(user_message, str) or not user_message.strip():
            return JsonResponse({'error': 'Message is required'}, status=400)
        if len(user_message) > 2000:
            return JsonResponse({'error': 'Message must not exceed 2000 characters.'}, status=400)
        if not isinstance(history, list):
            return JsonResponse({'error': 'History must be a list.'}, status=400)
        history = history[-20:]

        extra = {}
        if not user_id:
            tracker_key = _guest_tracker_key(request)
            allowed, used_count = consume_guest_question(tracker_key)
            if not allowed:
                return JsonResponse({
                    'reply': GUEST_LIMIT_MESSAGE,
                    'access': 'sign_in_required',
                    **guest_quota_payload(GUEST_QUESTION_LIMIT),
                })
            extra = guest_quota_payload(used_count)

        if is_fish_doctor_service_question(user_message):
            store_chat_turn(user_id, user_message, FISH_DOCTOR_REPLY)
            return JsonResponse({
                'reply': FISH_DOCTOR_REPLY,
                'access': 'member' if user_id else 'public',
                **extra,
            })

        language = str(request.data.get('language') or 'en').strip().lower()
        if language not in ('en', 'bn', 'hi'):
            language = 'en'

        answer_mode = resolve_answer_mode(user_message)
        try:
            return forward_chat_to_rag(
                user_message,
                history,
                user_id,
                answer_mode=answer_mode,
                access='member' if user_id else 'public',
                extra_payload=extra,
                language=language,
            )
        except requests.RequestException:
            # If RAG server is unreachable during dev/outage, return accurate KBTech overview
            if answer_mode == 'company':
                return JsonResponse({
                    'reply': public_company_reply(user_message),
                    'access': 'member' if user_id else 'public',
                    **extra,
                })
            raise

    except Exception as e:
        return JsonResponse({'error': mongo_error_message(e)}, status=500)


@csrf_exempt
@api_view(['GET'])
@permission_classes([AllowAny])
def chat_history(request):
    user_id = request.query_params.get('user_id')
    if not user_id:
        return JsonResponse({'error': 'user_id is required'}, status=400)
    try:
        records = list(
            get_database().chat_messages.find({'user_id': str(user_id)}, {'_id': 0})
            .sort('created_at', 1)
            .limit(200)
        )
        return JsonResponse({'messages': [{**item, 'created_at': item['created_at'].isoformat()} for item in records]})
    except Exception as error:
        return JsonResponse({'error': mongo_error_message(error)}, status=500)


@csrf_exempt
@api_view(['DELETE'])
@permission_classes([AllowAny])
def clear_chat_history(request):
    user_id = request.query_params.get('user_id')
    if not user_id:
        return JsonResponse({'error': 'user_id is required'}, status=400)
    try:
        get_database().chat_messages.delete_many({'user_id': str(user_id)})
        return JsonResponse({'status': 'cleared'})
    except Exception as error:
        return JsonResponse({'error': mongo_error_message(error)}, status=500)


@csrf_exempt
@api_view(['GET'])
@permission_classes([AllowAny])
def get_seasonal_advice(request):
    """
    Fetches daily seasonal advice using Gemini RAG and returns structured JSON.
    """
    try:
        season = get_current_season()
        query = (
            f"Act as an Aquaculture expert. Based on the current {season} season, "
            "provide a list of exactly 3 common fish diseases. "
            "Return ONLY a JSON object with this exact structure: "
            "{\"diseases\": [{\"name\": \"...\", \"description\": \"...\", \"severity\": \"High/Medium/Critical\", "
            "\"symptoms\": [\"...\", \"...\"], \"prevention\": \"...\", \"product\": \"...\"}]}"
        )

        response = requests.post(
            f"{RAG_BACKEND_URL}/api/chat/",
            json={'message': query, 'history': [], 'answer_mode': 'aquaculture'},
            timeout=45,
        )

        if response.status_code != 200:
            return JsonResponse({'error': 'RAG Backend error'}, status=response.status_code)

        rag_data = response.json()
        reply_text = rag_data.get('reply', '')

        json_match = re.search(r'\{.*\}', reply_text, re.DOTALL)
        if json_match:
            try:
                structured_data = json.loads(json_match.group(0))
                advice = {
                    'season': season,
                    'date': datetime.now().strftime("%Y-%m-%d"),
                    **structured_data
                }
                get_database().seasonal_disease_advice.update_one(
                    {'date': advice['date'], 'season': season},
                    {'$set': {**advice, 'updated_at': timezone.now()}},
                    upsert=True,
                )
                return JsonResponse(advice)
            except json.JSONDecodeError:
                pass

        advice = {
            'season': season,
            'date': datetime.now().strftime("%Y-%m-%d"),
            'advice_text': reply_text,
            'error': 'Could not parse structured JSON from AI. Displaying raw advice.'
        }
        get_database().seasonal_disease_advice.update_one(
            {'date': advice['date'], 'season': season},
            {'$set': {**advice, 'updated_at': timezone.now()}},
            upsert=True,
        )
        return JsonResponse(advice)

    except Exception as e:
        return JsonResponse({'error': str(e)}, status=500)
