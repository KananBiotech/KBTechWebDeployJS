"""Dedicated MongoDB connection for AI-VoiceAssistantDoctor."""

import os
from functools import lru_cache
from pymongo import ASCENDING, DESCENDING, MongoClient


@lru_cache(maxsize=1)
def get_database():
    uri = os.getenv("MONGODB_URI", "").strip()
    if not uri:
        raise RuntimeError("MONGODB_URI is not configured in AI-VoiceAssistantDoctor/.env")
    client = MongoClient(uri, serverSelectionTimeoutMS=6000, tz_aware=True)
    db_name = os.getenv("MONGODB_DB_NAME", "KBTeck").strip()
    database = client.get_default_database(default=db_name)
    database.voice_qa_memory.create_index(
        [
            ("user_id", ASCENDING),
            ("question_key", ASCENDING),
            ("date", ASCENDING),
            ("language", ASCENDING),
        ],
        unique=True,
    )
    database.voice_qa_memory.create_index(
        [("question_key", ASCENDING), ("language", ASCENDING), ("date", DESCENDING)]
    )
    database.sessions.create_index([("token", ASCENDING)], unique=True)
    return database
