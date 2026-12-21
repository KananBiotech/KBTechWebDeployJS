"""Unit tests for AI-VoiceAssistantDoctor deduplication, dynamic check, & multilingual scope."""

import unittest
from unittest.mock import patch

from genAI.assistant import AIVoiceGuideAssistant
from genAI.question_classifier import (
    classify_question,
    is_aquascience_question,
    normalize_question_key,
)


class FakeVoiceCollection:
    def __init__(self):
        self.docs = []
        self._id = 1

    def find_one(self, query, sort=None):
        matches = [d for d in self.docs if self._matches(d, query)]
        if not matches:
            return None
        if sort:
            field, direction = sort[0]
            matches.sort(key=lambda x: x.get(field, ""), reverse=(direction < 0))
        return matches[0]

    def find(self, query, projection=None):
        matches = [d for d in self.docs if self._matches(d, query)]
        return _FakeCursor(matches)

    def insert_one(self, doc):
        copy = dict(doc)
        copy["_id"] = self._id
        self._id += 1
        self.docs.append(copy)
        return type("Res", (), {"inserted_id": copy["_id"]})()

    def update_one(self, query, update):
        doc = self.find_one(query)
        if not doc:
            return
        for k, v in (update.get("$set") or {}).items():
            doc[k] = v
        for k, v in (update.get("$inc") or {}).items():
            doc[k] = doc.get(k, 0) + v

    def find_one_and_update(self, query, update, return_document=True):
        doc = self.find_one(query)
        if not doc:
            return None
        self.update_one(query, update)
        return doc

    def _matches(self, doc, query):
        for k, v in query.items():
            if isinstance(v, dict):
                if "$lt" in v and not (doc.get(k, "") < v["$lt"]):
                    return False
                if "$ne" in v and not (doc.get(k) != v["$ne"]):
                    return False
            elif doc.get(k) != v:
                return False
        return True


class _FakeCursor:
    def __init__(self, items):
        self.items = list(items)

    def sort(self, field, direction):
        self.items.sort(key=lambda x: str(x.get(field, "")), reverse=(direction < 0))
        return self

    def limit(self, n):
        return self.items[:n]


class FakeDB:
    def __init__(self):
        self.voice_qa_memory = FakeVoiceCollection()


class VoiceAssistantTests(unittest.TestCase):
    def test_classifier_supports_en_bn_hi_and_blocks_off_topic(self):
        self.assertEqual(classify_question("What is the weather today for my pond?"), "daily_dynamic")
        self.assertEqual(classify_question("আজকের আবহাওয়ায় পুকুরের যত্ন কীভাবে নেব?"), "daily_dynamic")
        self.assertEqual(classify_question("आज के मौसम में तालाब की देखभाल कैसे करें?"), "daily_dynamic")
        self.assertEqual(classify_question("What is the ideal pH for rohu fish?"), "static")
        self.assertEqual(classify_question("Who won the cricket match yesterday?"), "off_topic")
        self.assertFalse(is_aquascience_question("Write python code for a game"))

    def test_normalization_deduplicates_punctuation_and_case(self):
        k1 = normalize_question_key("What is ideal pH for fish?")
        k2 = normalize_question_key("  what is   ideal pH for fish!  ")
        self.assertEqual(k1, k2)

    @patch("genAI.assistant.generate_voice_reply")
    def test_same_day_duplicate_does_not_create_second_row(self, mock_gen):
        db = FakeDB()
        assistant = AIVoiceGuideAssistant()
        mock_gen.return_value = ("Ideal pH for carp ponds is 6.5 to 8.5.", "")

        first = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="Ramesh",
            question="What is ideal pH for carp fish?",
            language="en",
            date_override="2026-12-21",
        )
        self.assertEqual(len(db.voice_qa_memory.docs), 1)
        self.assertEqual(first["ask_count"], 1)

        with patch("genAI.assistant.random.random", return_value=0.1):
            second = assistant.answer(
                db=db,
                user_id="u1",
                farmer_name="Ramesh",
                question="what is ideal pH for carp fish",
                language="en",
                date_override="2026-12-21",
            )
        self.assertEqual(len(db.voice_qa_memory.docs), 1)
        self.assertTrue(second["duplicate_prevented"])
        self.assertEqual(second["ask_count"], 2)
        self.assertEqual(second["cache_status"], "same_day_reused_random")

    @patch("genAI.assistant.generate_voice_reply")
    def test_next_day_same_question_requests_rephrased_answer(self, mock_gen):
        db = FakeDB()
        assistant = AIVoiceGuideAssistant()
        mock_gen.side_effect = [
            ("Day 1: Keep pond pH between 6.5 and 8.5.", ""),
            ("Day 2: For healthy fish growth, aim for a pH range from 6.5 up to 8.5.", ""),
        ]

        assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="Ramesh",
            question="What is ideal pH for carp fish?",
            language="en",
            date_override="2026-12-21",
        )
        day2 = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="Ramesh",
            question="What is ideal pH for carp fish?",
            language="en",
            date_override="2026-12-22",
        )
        self.assertEqual(len(db.voice_qa_memory.docs), 2)
        self.assertEqual(day2["cache_status"], "next_day_rephrased")
        second_prompt = mock_gen.call_args_list[1].kwargs["system_prompt"]
        self.assertIn("Day 1: Keep pond pH between 6.5 and 8.5.", second_prompt)

    @patch("genAI.assistant.generate_voice_reply")
    def test_daily_dynamic_weather_question_always_calls_live_llm(self, mock_gen):
        db = FakeDB()
        assistant = AIVoiceGuideAssistant()
        mock_gen.side_effect = [
            ("Ramesh, it is 28°C right now, good for feeding.", ""),
            ("Ramesh, rain started now; check pH and hold heavy feeding.", ""),
        ]

        r1 = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="Ramesh",
            question="What is today's weather for my pond?",
            language="en",
            weather_context={"location": "Kolkata", "temperature_c": 28, "condition": "Clear"},
            date_override="2026-12-21",
        )
        r2 = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="Ramesh",
            question="What is today's weather for my pond?",
            language="en",
            weather_context={"location": "Kolkata", "temperature_c": 24, "condition": "Rain", "rain_mm": 5},
            date_override="2026-12-21",
        )
        self.assertEqual(mock_gen.call_count, 2)
        self.assertEqual(len(db.voice_qa_memory.docs), 1)
        self.assertEqual(r1["question_type"], "daily_dynamic")
        self.assertIn("rain", r2["reply"].lower())

    def test_off_topic_redirects_in_bengali_and_hindi(self):
        db = FakeDB()
        assistant = AIVoiceGuideAssistant()
        bn = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="অর্পণ",
            question="cricket match score today",
            language="bn",
        )
        hi = assistant.answer(
            db=db,
            user_id="u1",
            farmer_name="रमेश",
            question="write python code",
            language="hi",
        )
        self.assertEqual(bn["question_type"], "off_topic")
        self.assertIn("অর্পণ", bn["reply"])
        self.assertEqual(hi["question_type"], "off_topic")
        self.assertIn("रमेश", hi["reply"])
        self.assertEqual(len(db.voice_qa_memory.docs), 0)


if __name__ == "__main__":
    unittest.main()
