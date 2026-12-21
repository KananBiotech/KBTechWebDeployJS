"""MongoDB deduplication & daily/random answer variation store for AI Voice Guide.

Rules enforced per user prompt:
1. Same user + same question + same day + same language:
   - NEVER store a duplicate document in the database.
   - Unique compound index: ``(user_id, question_key, date, language)``.
2. Static (non-daily) questions asked again on the same day (or by another user):
   - Randomly serves either a previous answer variation or a fresh phrasing
     with the same meaning (saving at most a few distinct variations inside
     the SAME document, never duplicating the row).
3. Same user + same static question on the NEXT day (new YYYY-MM-DD):
   - Generates a differently phrased answer with the exact SAME core meaning
     (explicitly avoiding yesterday's wording) and stores it under today's date.
4. Daily / dynamic / session questions (weather, temperature, today's tasks,
   live feeding/aeration advice, greetings):
   - Verified FIRST by classifier; ALWAYS answered fresh with live context
     instead of serving stale cached data!
"""

from __future__ import annotations

import random
from datetime import datetime, timezone
from typing import Any


def today_str() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def find_today_entry(
    db: Any,
    *,
    user_id: str,
    question_key: str,
    language: str,
    date_str: str,
) -> dict[str, Any] | None:
    if db is None:
        return None
    try:
        return db.voice_qa_memory.find_one(
            {
                "user_id": str(user_id),
                "question_key": question_key,
                "language": language,
                "date": date_str,
            }
        )
    except Exception:
        return None


def find_previous_day_entry(
    db: Any,
    *,
    user_id: str,
    question_key: str,
    language: str,
    today_date: str,
) -> dict[str, Any] | None:
    if db is None:
        return None
    try:
        return db.voice_qa_memory.find_one(
            {
                "user_id": str(user_id),
                "question_key": question_key,
                "language": language,
                "date": {"$lt": today_date},
            },
            sort=[("date", -1)],
        )
    except Exception:
        return None


def find_other_user_static_answers(
    db: Any,
    *,
    user_id: str,
    question_key: str,
    language: str,
    limit: int = 5,
) -> list[str]:
    if db is None:
        return []
    try:
        docs = db.voice_qa_memory.find(
            {
                "user_id": {"$ne": str(user_id)},
                "question_key": question_key,
                "language": language,
                "question_type": "static",
            },
            {"latest_answer": 1, "answer_variations": 1},
        ).sort("updated_at", -1).limit(limit)

        pool: list[str] = []
        for doc in docs:
            for ans in doc.get("answer_variations") or []:
                if ans and ans not in pool:
                    pool.append(ans)
            latest = doc.get("latest_answer")
            if latest and latest not in pool:
                pool.append(latest)
        return pool
    except Exception:
        return []


def pick_random_answer(variations: list[str]) -> str:
    clean = [str(v).strip() for v in variations if str(v).strip()]
    return random.choice(clean) if clean else ""


def record_qa_entry(
    db: Any,
    *,
    user_id: str,
    farmer_name: str,
    question_key: str,
    question_text: str,
    answer_text: str,
    language: str,
    date_str: str,
    question_type: str,
    variation_reason: str,
    previous_date_ref: str | None = None,
) -> dict[str, Any]:
    """Upsert without creating duplicate rows for the same (user, question, date, language)."""
    now = datetime.now(timezone.utc)
    if db is None:
        return {"ask_count": 1, "duplicate_prevented": False}

    existing = find_today_entry(
        db,
        user_id=user_id,
        question_key=question_key,
        language=language,
        date_str=date_str,
    )
    if existing:
        existing_variations = list(existing.get("answer_variations") or [])
        if answer_text and answer_text not in existing_variations:
            existing_variations.append(answer_text)
            if len(existing_variations) > 6:
                existing_variations = existing_variations[-6:]

        new_count = int(existing.get("ask_count", 1)) + 1
        db.voice_qa_memory.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "latest_answer": answer_text,
                    "answer_variations": existing_variations,
                    "question_type": question_type,
                    "variation_reason": variation_reason,
                    "updated_at": now,
                },
                "$inc": {"ask_count": 1},
            },
        )
        return {"ask_count": new_count, "duplicate_prevented": True}

    doc: dict[str, Any] = {
        "user_id": str(user_id),
        "farmer_name": farmer_name,
        "question_key": question_key,
        "question_text": question_text.strip(),
        "language": language,
        "date": date_str,
        "question_type": question_type,
        "latest_answer": answer_text,
        "answer_variations": [answer_text] if answer_text else [],
        "variation_reason": variation_reason,
        "ask_count": 1,
        "created_at": now,
        "updated_at": now,
    }
    if previous_date_ref:
        doc["previous_date_ref"] = previous_date_ref

    db.voice_qa_memory.insert_one(doc)
    return {"ask_count": 1, "duplicate_prevented": False}


def bump_ask_count(db: Any, doc_id: Any, selected_answer: str) -> int:
    if db is None:
        return 1
    try:
        now = datetime.now(timezone.utc)
        res = db.voice_qa_memory.find_one_and_update(
            {"_id": doc_id},
            {
                "$inc": {"ask_count": 1},
                "$set": {"latest_answer": selected_answer, "updated_at": now},
            },
            return_document=True,
        )
        return int(res.get("ask_count", 1)) if res else 1
    except Exception:
        return 1
