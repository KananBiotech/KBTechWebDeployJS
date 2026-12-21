"""KBTech AI Voice Guide Assistant orchestrator (Bengali / English / Hindi).

Knows the signed-in farmer by name, reads live weather & daily farm activities,
restricts answers strictly to aquascience/weather/KBTech topics, prevents
duplicate same-day database rows, refreshes daily/session/weather answers live,
and provides differently-phrased answers on the next day or randomly on rapid
repeat questions while preserving exact meaning.
"""

from __future__ import annotations

import random
from typing import Any

from .gemini_voice import generate_voice_reply, get_generation_model
from .memory_store import (
    bump_ask_count,
    find_other_user_static_answers,
    find_previous_day_entry,
    find_today_entry,
    pick_random_answer,
    record_qa_entry,
    today_str,
)
from .question_classifier import classify_question, normalize_question_key

LANGUAGE_META = {
    "en": {
        "name": "English",
        "speech_lang": "en-IN",
        "off_topic": (
            "{name}, I am your KBTech Aquascience Voice Guide. I can only help with "
            "fish farming, pond water quality, fish health, weather impact on aquaculture, "
            "your daily farm activities, and KBTech (Kanan Biotech Private Limited). "
            "Please ask an aquaculture or weather question!"
        ),
    },
    "bn": {
        "name": "Bengali (বাংলা)",
        "speech_lang": "bn-IN",
        "off_topic": (
            "{name}, আমি আপনার KBTech অ্যাকোয়াসায়েন্স ভয়েস গাইড। আমি শুধুমাত্র মাছ চাষ, "
            "পুকুরের জলের মান, মাছের রোগ ও স্বাস্থ্য, আবহাওয়া ও মাছের ওপর তার প্রভাব, "
            "আপনার দৈনন্দিন খামারের কাজ এবং KBTech (কানন বায়োটেক প্রাইভেট লিমিটেড) বিষয়ে "
            "সাহায্য করতে পারি। দয়া করে মাছ চাষ বা আবহাওয়া সংক্রান্ত প্রশ্ন করুন!"
        ),
    },
    "hi": {
        "name": "Hindi (हिन्दी)",
        "speech_lang": "hi-IN",
        "off_topic": (
            "{name}, मैं आपका KBTech एक्वासाइंस वॉइस गाइड हूँ। मैं केवल मछली पालन, "
            "तालाब के पानी की गुणवत्ता, मछलियों के स्वास्थ्य और रोग, मौसम का मत्स्य पालन पर प्रभाव, "
            "आपके दैनिक फार्म कार्यों और KBTech (कानन बायोटेक प्राइवेट लिमिटेड) से जुड़े सवालों में "
            "मदद कर सकता हूँ। कृपया मछली पालन या मौसम से जुड़ा सवाल पूछें!"
        ),
    },
}


def _format_weather_context(weather: dict[str, Any] | None) -> str:
    if not weather or not isinstance(weather, dict):
        return "Live weather data is currently unavailable."
    loc = weather.get("location") or "Farm location"
    temp = weather.get("temperature_c")
    feels = weather.get("feels_like_c")
    humidity = weather.get("humidity")
    wind = weather.get("wind_kmh")
    cond = weather.get("condition") or "Unknown"
    rain = weather.get("rain_mm")
    advisories = weather.get("advisories") or []
    adv_text = "; ".join(
        f"{a.get('title')}: {a.get('message')}" for a in advisories if isinstance(a, dict)
    )
    return (
        f"Location: {loc}\n"
        f"Condition: {cond}\n"
        f"Temperature: {temp} °C (Feels like: {feels} °C)\n"
        f"Humidity: {humidity}%\n"
        f"Wind: {wind} km/h\n"
        f"Rainfall: {rain} mm\n"
        f"Pond Advisories: {adv_text or 'Standard monitoring.'}"
    )


def _format_activities_context(activities: list[dict[str, Any]] | None) -> str:
    if not activities:
        return "No farmer activities logged yet for today."
    lines = []
    for item in activities[:10]:
        status = "Done" if item.get("completed") else "Pending"
        time_lbl = f" at {item.get('scheduled_time')}" if item.get("scheduled_time") else ""
        lines.append(f"- [{status}] {item.get('title')}{time_lbl} ({item.get('category', 'General')})")
    return "\n".join(lines)


def _build_system_prompt(
    *,
    farmer_name: str,
    language: str,
    date_str: str,
    weather_context: dict[str, Any] | None,
    activities_context: list[dict[str, Any]] | None,
    rephrase_from: str | None = None,
) -> str:
    lang_info = LANGUAGE_META[language]
    rephrase_instruction = ""
    if rephrase_from:
        rephrase_instruction = (
            "\nIMPORTANT REPHRASING RULE:\n"
            "The user has heard a previous version of this answer before. "
            "Provide a FRESH, DIFFERENTLY WORDED explanation with the EXACT SAME factual meaning "
            "and practical guidance. Do NOT copy the previous wording verbatim.\n"
            f"Previous answer to rephrase away from:\n\"\"\"{rephrase_from}\"\"\"\n"
        )

    return (
        f"You are the official AI Voice Guide Doctor & Aquaculture Advisor for KBTech "
        f"(full legal name: Kanan Biotech Private Limited; directors: Arindam Mondal and Suchandra Mondal).\n"
        f"You are speaking LIVE with farmer **{farmer_name}** on **{date_str}**.\n"
        f"REQUIRED RESPONSE LANGUAGE: **{lang_info['name']}**. Respond ENTIRELY in {lang_info['name']} "
        f"(use natural spoken script for Bengali/Hindi — not transliterated English).\n\n"
        "STRICT RULES:\n"
        f"1. Address {farmer_name} warmly by name naturally (short and friendly, suited for live voice playback).\n"
        "2. ONLY answer aquascience, fish farming, pond management, water quality, fish disease/health, "
        "live weather impact on fish ponds, farmer daily activities, and KBTech company topics.\n"
        "3. Politely redirect any unrelated topic back to fish farming and weather.\n"
        "4. Keep voice replies crisp, warm, and fast to listen to: 2–3 short natural sentences (under 55 words unless asked for more detail). "
        "Avoid markdown tables, raw asterisks, or long URLs that sound bad when read aloud.\n"
        "5. Use the live weather and today's activities below when relevant (especially for feeding, "
        "oxygen/aeration, rain/lime/pH, and daily schedules).\n"
        "6. For severe fish disease or mass mortality, advise isolating affected fish immediately and "
        "consulting a local fisheries officer, aquatic veterinarian, or KBTech fish-health experts.\n"
        f"{rephrase_instruction}\n"
        f"[LIVE FARM WEATHER]\n{_format_weather_context(weather_context)}\n\n"
        f"[TODAY'S FARMER ACTIVITIES]\n{_format_activities_context(activities_context)}"
    )


def _build_contents(history: list[dict[str, Any]] | None, question: str) -> list[dict[str, Any]]:
    contents: list[dict[str, Any]] = []
    for msg in (history or [])[-8:]:
        if not isinstance(msg, dict):
            continue
        text = str(msg.get("content") or "").strip()
        if not text:
            continue
        role = "model" if msg.get("role") in ("assistant", "model") else "user"
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += f"\n{text}"
        else:
            contents.append({"role": role, "parts": [{"text": text}]})

    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"][0]["text"] += f"\n{question}"
    else:
        contents.append({"role": "user", "parts": [{"text": question}]})

    while contents and contents[0]["role"] == "model":
        contents.pop(0)
    return contents


class AIVoiceGuideAssistant:
    """High-level controller for the KBTech multilingual AI Voice Guide."""

    def answer(
        self,
        *,
        db: Any,
        user_id: str,
        farmer_name: str,
        question: str,
        language: str = "en",
        weather_context: dict[str, Any] | None = None,
        activities_context: list[dict[str, Any]] | None = None,
        history: list[dict[str, Any]] | None = None,
        server_url: str = "",
        date_override: str | None = None,
    ) -> dict[str, Any]:
        clean_name = (farmer_name or "Farmer").strip().split("@")[0][:60]
        clean_question = str(question or "").strip()
        lang = language if language in LANGUAGE_META else "en"
        date_str = date_override or today_str()
        question_key = normalize_question_key(clean_question)
        question_type = classify_question(clean_question)

        # 1. Domain guardrail: Aquascience & weather only.
        if question_type == "off_topic":
            reply = LANGUAGE_META[lang]["off_topic"].format(name=clean_name)
            return {
                "reply": reply,
                "language": lang,
                "speech_lang": LANGUAGE_META[lang]["speech_lang"],
                "question_type": "off_topic",
                "cache_status": "off_topic_redirect",
                "duplicate_prevented": False,
                "date": date_str,
                "ask_count": 0,
                "model": get_generation_model(),
            }

        rephrase_from: str | None = None
        previous_date_ref: str | None = None
        variation_reason = "fresh_generated"

        # 2. Check DB FIRST before answering:
        #    - daily_dynamic / session_dynamic: ALWAYS verify & answer fresh using live context.
        #    - static: apply deduplication, same-day random reuse/variation, and next-day rephrasing.
        today_doc = find_today_entry(
            db,
            user_id=user_id,
            question_key=question_key,
            language=lang,
            date_str=date_str,
        )

        if question_type == "static":
            if today_doc:
                variations = [v for v in (today_doc.get("answer_variations") or []) if v]
                # Rapid repeat on the same day: randomly return a previous answer OR generate
                # a fresh differently-phrased variation (stored inside the SAME doc — NO duplicate row!).
                use_cached = bool(variations) and (len(variations) >= 3 or random.random() < 0.55)
                if use_cached:
                    chosen = pick_random_answer(variations)
                    ask_count = bump_ask_count(db, today_doc["_id"], chosen)
                    return {
                        "reply": chosen,
                        "language": lang,
                        "speech_lang": LANGUAGE_META[lang]["speech_lang"],
                        "question_type": question_type,
                        "cache_status": "same_day_reused_random",
                        "duplicate_prevented": True,
                        "date": date_str,
                        "ask_count": ask_count,
                        "model": get_generation_model(),
                    }
                rephrase_from = today_doc.get("latest_answer") or (variations[-1] if variations else None)
                variation_reason = "same_day_fresh_variation"
            else:
                prev_doc = find_previous_day_entry(
                    db,
                    user_id=user_id,
                    question_key=question_key,
                    language=lang,
                    today_date=date_str,
                )
                if prev_doc:
                    rephrase_from = prev_doc.get("latest_answer")
                    previous_date_ref = prev_doc.get("date")
                    variation_reason = "next_day_rephrased"
                else:
                    # Another user already asked this static question: randomly reuse
                    # an existing answer OR generate a fresh phrasing with the same meaning.
                    other_answers = find_other_user_static_answers(
                        db, user_id=user_id, question_key=question_key, language=lang
                    )
                    if other_answers and random.random() < 0.45:
                        chosen = pick_random_answer(other_answers)
                        meta = record_qa_entry(
                            db,
                            user_id=user_id,
                            farmer_name=clean_name,
                            question_key=question_key,
                            question_text=clean_question,
                            answer_text=chosen,
                            language=lang,
                            date_str=date_str,
                            question_type=question_type,
                            variation_reason="cross_user_random",
                        )
                        return {
                            "reply": chosen,
                            "language": lang,
                            "speech_lang": LANGUAGE_META[lang]["speech_lang"],
                            "question_type": question_type,
                            "cache_status": "cross_user_random",
                            "duplicate_prevented": meta["duplicate_prevented"],
                            "date": date_str,
                            "ask_count": meta["ask_count"],
                            "model": get_generation_model(),
                        }
        else:
            variation_reason = f"{question_type}_live_verified"

        # 3. Generate live reply via Gemini with 4-key failover.
        system_prompt = _build_system_prompt(
            farmer_name=clean_name,
            language=lang,
            date_str=date_str,
            weather_context=weather_context,
            activities_context=activities_context,
            rephrase_from=rephrase_from,
        )
        contents = _build_contents(history, clean_question)
        reply, error = generate_voice_reply(
            system_prompt=system_prompt,
            contents=contents,
            temperature=0.6 if rephrase_from else 0.35,
            server_url=server_url,
        )
        if error or not reply:
            raise RuntimeError(error or "Could not generate voice response.")

        # 4. Save/update deduplicated record in MongoDB.
        meta = record_qa_entry(
            db,
            user_id=user_id,
            farmer_name=clean_name,
            question_key=question_key,
            question_text=clean_question,
            answer_text=reply,
            language=lang,
            date_str=date_str,
            question_type=question_type,
            variation_reason=variation_reason,
            previous_date_ref=previous_date_ref,
        )

        return {
            "reply": reply,
            "language": lang,
            "speech_lang": LANGUAGE_META[lang]["speech_lang"],
            "question_type": question_type,
            "cache_status": variation_reason,
            "duplicate_prevented": meta["duplicate_prevented"],
            "date": date_str,
            "ask_count": meta["ask_count"],
            "model": get_generation_model(),
        }
