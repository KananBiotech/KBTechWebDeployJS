"""Multilingual (English / Bengali / Hindi) question classifier & normalizer.

Verifies two critical properties BEFORE reading/writing the database:
1. Domain scope: Only aquascience, fish farming, pond, weather, farmer activity,
   and KBTech (Kanan Biotech Private Limited) questions are answered.
2. Volatility / freshness class:
   - ``daily_dynamic``: weather, forecast, today's/current conditions, season,
     time-sensitive feeding/aeration/treatment questions. Always regenerated
     with live context!
   - ``session_dynamic``: greetings, farmer's personal tasks/progress, or
     follow-up references depending on the active conversation.
   - ``static``: stable factual aquascience or KBTech company knowledge where
     deduplication, same-day random reuse, and next-day rephrasing apply.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata

# ── Aquascience & KBTech domain keywords (EN / BN / HI) ─────────
AQUA_KEYWORDS = {
    # English
    "fish", "fishing", "aqua", "aquaculture", "aquafarm", "aquafarming",
    "aquascience", "pond", "tank", "water", "oxygen", "do", "ph", "ammonia",
    "nitrite", "nitrate", "alkalinity", "salinity", "hardness", "turbidity",
    "plankton", "algae", "lime", "zeolite", "probiotic", "probiotics",
    "biofloc", "ras", "aerator", "aeration", "feed", "feeding", "pellet",
    "fcr", "fingerling", "fry", "spawn", "hatchery", "stocking", "density",
    "harvest", "harvesting", "mortality", "dead", "dying", "disease",
    "symptom", "symptoms", "treatment", "medicine", "ulcer", "eus", "ich",
    "white spot", "fin rot", "tail rot", "dropsy", "gill", "parasite",
    "fungus", "bacterial", "viral", "rohu", "rui", "catla", "katla",
    "mrigal", "tilapia", "pangasius", "catfish", "magur", "singi", "shrimp",
    "prawn", "carp", "weather", "rain", "rainfall", "monsoon", "summer",
    "winter", "temperature", "temp", "humidity", "wind", "storm", "cyclone",
    "cloud", "cloudy", "sunny", "heat", "cold", "forecast", "climate",
    "season", "farm", "farmer", "farming", "activity", "activities", "task",
    "tasks", "schedule", "checklist", "today", "morning", "evening",
    "night", "kbtech", "kanan", "biotech", "director", "arindam", "suchandra",
    "doctor", "vet", "veterinarian", "expert", "contact", "dashboard",
    "hello", "hi", "hey", "namaste", "namaskar", "good morning",
    "good afternoon", "good evening", "help", "guide", "thanks", "thank you",
    "who am i", "my name",
    # Bengali
    "মাছ", "পুকুর", "জল", "অক্সিজেন", "পিএইচ", "অ্যামোনিয়া", "চুন", "খাবার",
    "ফিড", "রোগ", "অসুখ", "ওষুধ", "মারা", "বৃষ্টি", "আবহাওয়া", "তাপমাত্রা",
    "গরম", "ঠান্ডা", "বর্ষা", "শীত", "গ্রীষ্ম", "বাতাস", "ঝড়", "পূর্বাভাস",
    "চাষ", "মাছচাষ", "অ্যাকোয়াকালচার", "পোনা", "রুই", "কাতলা", "মৃগেল",
    "তেলাপিয়া", "পাঙ্গাস", "মাগুর", "শিং", "চিংড়ি", "বায়োফ্লক", "প্রোবায়োটিক",
    "এয়ারেটর", "কাজ", "তালিকা", "আজ", "আজকের", "এখন", "সকাল", "সন্ধ্যা",
    "রাত", "ডাক্তার", "কেবিটেক", "কানন", "বায়োটেক", "নমস্কার", "হ্যালো",
    "আমার নাম", "ধন্যবাদ", "সাহায্য", "পরামর্শ", "মজুদ", "উৎপাদন", "পানির",
    # Hindi
    "मछली", "तालाब", "पानी", "ऑक्सीजन", "पीएच", "अमोनिया", "चूना", "दाना",
    "खाना", "चारा", "बीमारी", "रोग", "दवा", "उपचार", "मर", "बारिश", "मौसम",
    "तापमान", "गर्मी", "ठंड", "सर्दी", "मानसून", "बरसात", "हवा", "तूफान",
    "पूर्वानुमान", "खेती", "मत्स्य", "पालन", "बीज", "रोहू", "कतला", "मृगल",
    "तिलापिया", "पंगासियस", "मांगुर", "झींगा", "बायोफ्लॉक", "प्रोबायोटिक",
    "एयरेटर", "काम", "गतिविधि", "आज", "अभी", "सुबह", "शाम", "रात",
    "डॉक्टर", "केबीटेक", "कानन", "बायोटेक", "नमस्ते", "हेलो", "मेरा नाम",
    "धन्यवाद", "मदद", "सलाह", "जलवायु", "नमी",
}

# ── Daily / Weather / Time-sensitive markers ────────────────────
DAILY_DYNAMIC_MARKERS = {
    # English
    "weather", "forecast", "rain", "raining", "rainfall", "temperature", "temp",
    "humidity", "wind", "storm", "cyclone", "cloud", "cloudy", "sunny",
    "today", "todays", "tonight", "tomorrow", "right now", "now", "currently",
    "current", "this morning", "this afternoon", "this evening", "this week",
    "outside", "live", "climate", "daily", "latest", "recent", "should i feed now",
    "should i run aerator", "sunrise", "sunset", "pressure",
    # Bengali
    "আবহাওয়া", "পূর্বাভাস", "বৃষ্টি", "তাপমাত্রা", "আজ", "আজকের", "এখন",
    "বর্তমান", "আগামীকাল", "সকালে", "সন্ধ্যায়", "রাতে", "বাতাস", "ঝড়", "আর্দ্রতা",
    # Hindi
    "मौसम", "पूर्वानुमान", "बारिश", "तापमान", "आज", "अभी", "कल", "वर्तमान",
    "सुबह", "शाम", "रात", "हवा", "तूफान", "नमी", "धूप", "बादल",
}

# ── Session / Personal / Follow-up markers ──────────────────────
SESSION_DYNAMIC_MARKERS = {
    # English
    "hello", "hi", "hey", "namaste", "namaskar", "good morning",
    "good afternoon", "good evening", "my name", "who am i", "my task",
    "my tasks", "my activity", "my activities", "my checklist", "my farm",
    "pending", "completed", "what should i do next", "next step",
    "explain again", "tell me more", "more detail", "in short", "summarize",
    "repeat", "that", "this", "it",
    # Bengali
    "নমস্কার", "হ্যালো", "হাই", "আমার নাম", "আমার কাজ", "পরের কাজ", "আবার বলো",
    "আরও বলো", "বিস্তারিত", "সংক্ষেপে", "তালিকা",
    # Hindi
    "नमस्ते", "हेलो", "हाय", "मेरा नाम", "मेरा काम", "अगला काम", "फिर से बताओ",
    "और बताओ", "विस्तार", "संक्षेप", "सूची",
}

# Off-topic strong signals (entertainment, coding, politics, sports, etc.)
OFF_TOPIC_MARKERS = {
    "cricket", "football", "soccer", "movie", "film", "song", "music", "actor",
    "actress", "bollywood", "hollywood", "politics", "election", "minister",
    "stock market", "crypto", "bitcoin", "python code", "javascript", "java code",
    "write code", "homework", "math problem", "recipe", "biryani", "cake",
    "joke", "love story", "girlfriend", "boyfriend", "game", "pubg", "free fire",
}


def normalize_question_key(question: str) -> str:
    """Create a deterministic normalized key preserving EN/BN/HI characters."""
    text = unicodedata.normalize("NFKC", str(question or "")).casefold().strip()
    # Keep Unicode letters, combining marks (essential for Bengali/Hindi matras),
    # digits, and spaces.
    cleaned_chars = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat[0] in ("L", "M", "N") or ch.isspace():
            cleaned_chars.append(ch)
        else:
            cleaned_chars.append(" ")
    normalized = re.sub(r"\s+", " ", "".join(cleaned_chars)).strip()
    if not normalized:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()[:24]
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:24]


def _has_marker(text: str, markers: set[str]) -> bool:
    lowered = unicodedata.normalize("NFKC", str(text or "")).casefold()
    for marker in markers:
        if marker.isascii() and " " not in marker:
            if re.search(rf"(?<!\w){re.escape(marker)}(?!\w)", lowered):
                return True
        else:
            if marker in lowered:
                return True
    return False


def is_aquascience_question(question: str) -> bool:
    """Return True if the question belongs to aquascience, weather, activities, or KBTech."""
    text = str(question or "").strip()
    if not text:
        return False

    has_off = _has_marker(text, OFF_TOPIC_MARKERS)
    if has_off:
        # Only allow if it explicitly mentions a core aquaculture/fish/pond/weather topic
        core_aqua = {
            "fish", "aqua", "aquaculture", "aquafarm", "pond", "water", "oxygen",
            "ph", "ammonia", "weather", "rain", "kbtech", "kanan", "biotech",
            "মাছ", "পুকুর", "জল", "আবহাওয়া", "मछली", "तालाब", "पानी", "मौसम",
        }
        if not _has_marker(text, core_aqua):
            return False

    has_aqua = _has_marker(text, AQUA_KEYWORDS)
    if has_aqua:
        return True
    # Very short conversational questions ("what next?", "why?") are allowed in
    # context so natural voice dialogue stays smooth.
    words = text.split()
    return len(words) <= 3


def classify_question(question: str) -> str:
    """Classify a question as ``daily_dynamic``, ``session_dynamic``, ``static``, or ``off_topic``."""
    if not is_aquascience_question(question):
        return "off_topic"
    if _has_marker(question, DAILY_DYNAMIC_MARKERS):
        return "daily_dynamic"
    if _has_marker(question, SESSION_DYNAMIC_MARKERS):
        return "session_dynamic"
    return "static"
