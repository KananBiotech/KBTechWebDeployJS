import json
from unittest.mock import Mock, patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory

from .ai_views import GUEST_QUESTION_LIMIT, ai_chat_proxy


class AIChatAccessTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def post_chat(self, message, guest_id="test-guest"):
        request = self.factory.post(
            "/api/ai/chat/",
            {"message": message, "history": [], "guest_id": guest_id},
            format="json",
        )
        response = ai_chat_proxy(request)
        return response.status_code, json.loads(response.content)

    @patch("authentication.ai_views.consume_guest_question", return_value=(True, 1))
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.authenticated_user_id", return_value=None)
    def test_guest_first_five_questions_can_ask_about_fish_and_company(
        self, _authenticated_user_id, post, consume
    ):
        rag_response = Mock(status_code=200)
        rag_response.json.return_value = {"reply": "Keep dissolved oxygen above 5 mg/L."}
        post.return_value = rag_response

        status, payload = self.post_chat("What are common fish disease symptoms?")

        self.assertEqual(status, 200)
        self.assertEqual(payload["access"], "public")
        self.assertEqual(payload["guest_questions_used"], 1)
        self.assertEqual(payload["guest_questions_limit"], GUEST_QUESTION_LIMIT)
        self.assertEqual(payload["remaining_questions"], GUEST_QUESTION_LIMIT - 1)
        self.assertEqual(post.call_args.kwargs["json"]["answer_mode"], "aquaculture")
        consume.assert_called_once()

    @patch("authentication.ai_views.consume_guest_question", return_value=(False, 5))
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.authenticated_user_id", return_value=None)
    def test_guest_blocked_after_five_questions(
        self, _authenticated_user_id, post, consume
    ):
        status, payload = self.post_chat("Sixth question about KBTech")

        self.assertEqual(status, 200)
        self.assertEqual(payload["access"], "sign_in_required")
        self.assertEqual(payload["guest_questions_used"], 5)
        self.assertEqual(payload["remaining_questions"], 0)
        self.assertIn("create an account", payload["reply"].lower())
        self.assertIn("sign in", payload["reply"].lower())
        post.assert_not_called()
        consume.assert_called_once()

    @patch("authentication.ai_views.consume_guest_question", return_value=(True, 1))
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.authenticated_user_id", return_value=None)
    def test_guest_fish_doctor_question_gets_verified_answer(
        self, _authenticated_user_id, post, _consume
    ):
        status, payload = self.post_chat("Fish doctor avilable.?")

        self.assertEqual(status, 200)
        self.assertEqual(payload["access"], "public")
        self.assertIn("Yes.", payload["reply"])
        self.assertIn("Kanan Biotech Private Limited", payload["reply"])
        self.assertIn("info@kananbiotech.com", payload["reply"])
        post.assert_not_called()

    @patch("authentication.ai_views.get_database")
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.authenticated_user_id", return_value="user-1")
    def test_member_fish_doctor_question_gets_verified_answer(
        self, _authenticated_user_id, post, get_database
    ):
        status, payload = self.post_chat("Are fish doctors available at KBTech?")

        self.assertEqual(status, 200)
        self.assertEqual(payload["access"], "member")
        self.assertIn("Yes.", payload["reply"])
        post.assert_not_called()
        get_database.return_value.chat_messages.insert_many.assert_called_once()

    @patch("authentication.ai_views.authenticated_user_id", return_value="user-1")
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.get_database")
    def test_member_company_question_uses_website_knowledge(
        self, get_database, post, _authenticated_user_id
    ):
        rag_response = Mock(status_code=200)
        rag_response.json.return_value = {"reply": "KBTech directors are Arindam Mondal and Suchandra Mondal."}
        post.return_value = rag_response

        status, payload = self.post_chat("Who is a director in Kanan Biotech?")

        self.assertEqual(status, 200)
        self.assertEqual(payload["access"], "member")
        self.assertIn("Arindam Mondal and Suchandra Mondal", payload["reply"])
        self.assertEqual(post.call_args.kwargs["json"]["answer_mode"], "company")
        get_database.return_value.chat_messages.insert_many.assert_called_once()

    @patch("authentication.ai_views.get_database")
    @patch("authentication.ai_views.requests.post")
    @patch("authentication.ai_views.authenticated_user_id", return_value="user-1")
    def test_member_fish_question_is_forwarded_to_rag(
        self, _authenticated_user_id, post, get_database
    ):
        rag_response = Mock(status_code=200)
        rag_response.json.return_value = {"reply": "Aquaculture answer"}
        post.return_value = rag_response

        status, payload = self.post_chat("How can I improve fish pond water quality?")

        self.assertEqual(status, 200)
        self.assertEqual(payload["reply"], "Aquaculture answer")
        post.assert_called_once()
        self.assertEqual(post.call_args.kwargs["json"]["answer_mode"], "aquaculture")
        get_database.return_value.chat_messages.insert_many.assert_called_once()
