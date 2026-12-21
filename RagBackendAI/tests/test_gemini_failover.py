import unittest
from unittest.mock import Mock, patch

from RagSystem import gemini_client


def _http_response(status_code, payload):
    resp = Mock()
    resp.status_code = status_code
    resp.json.return_value = payload
    resp.text = str(payload)
    return resp


class GeminiFailoverTests(unittest.TestCase):
    def setUp(self):
        gemini_client._last_alert_sent.clear()

    @patch("RagSystem.gemini_client.send_admin_api_key_alert")
    @patch("RagSystem.gemini_client.requests.post")
    def test_moves_to_next_key_when_first_key_expires(self, post, send_alert):
        post.side_effect = [
            _http_response(401, {"error": {"status": "UNAUTHENTICATED", "message": "API key expired"}}),
            _http_response(200, {"candidates": [{"content": {"parts": [{"text": "Answer from key 2"}]}}]}),
        ]

        reply, error = gemini_client.generate_text(
            system_prompt="Be helpful",
            contents=[{"role": "user", "parts": [{"text": "What does KBTech do?"}]}],
            api_keys=[("GEMINI_API_KEY_1", "k1"), ("GEMINI_API_KEY_2", "k2"), ("GEMINI_API_KEY_3", "k3")],
        )

        self.assertEqual(error, "")
        self.assertEqual(reply, "Answer from key 2")
        self.assertEqual(post.call_count, 2)
        send_alert.assert_not_called()

    @patch("RagSystem.gemini_client.send_admin_api_key_alert")
    @patch("RagSystem.gemini_client.requests.post")
    def test_warns_admin_when_reaching_last_key(self, post, send_alert):
        post.side_effect = [
            _http_response(429, {"error": {"status": "RESOURCE_EXHAUSTED", "message": "Quota exceeded"}}),
            _http_response(401, {"error": {"status": "UNAUTHENTICATED", "message": "API key expired"}}),
            _http_response(403, {"error": {"status": "PERMISSION_DENIED", "message": "Key revoked"}}),
            _http_response(200, {"candidates": [{"content": {"parts": [{"text": "Saved by key 4"}]}}]}),
        ]

        reply, error = gemini_client.generate_text(
            system_prompt="Be helpful",
            contents=[{"role": "user", "parts": [{"text": "Hi"}]}],
            api_keys=[
                ("GEMINI_API_KEY_1", "k1"),
                ("GEMINI_API_KEY_2", "k2"),
                ("GEMINI_API_KEY_3", "k3"),
                ("GEMINI_API_KEY_4", "k4"),
            ],
            server_url="https://kbtech-1.onrender.com",
        )

        self.assertEqual(error, "")
        self.assertEqual(reply, "Saved by key 4")
        send_alert.assert_called_once()
        kwargs = send_alert.call_args.kwargs
        self.assertEqual(kwargs["alert_type"], "last_key_active")
        self.assertEqual(kwargs["severity"], "WARNING")
        self.assertEqual(kwargs["active_key"], "GEMINI_API_KEY_4")
        self.assertEqual(kwargs["failed_keys"], ["GEMINI_API_KEY_1", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"])

    @patch("RagSystem.gemini_client.send_admin_api_key_alert")
    @patch("RagSystem.gemini_client.requests.post")
    def test_sends_critical_alert_when_all_four_keys_expire(self, post, send_alert):
        post.side_effect = [
            _http_response(401, {"error": {"status": "UNAUTHENTICATED", "message": "API key expired"}})
            for _ in range(4)
        ]

        reply, error = gemini_client.generate_text(
            system_prompt="Be helpful",
            contents=[{"role": "user", "parts": [{"text": "Hi"}]}],
            api_keys=[
                ("GEMINI_API_KEY_1", "k1"),
                ("GEMINI_API_KEY_2", "k2"),
                ("GEMINI_API_KEY_3", "k3"),
                ("GEMINI_API_KEY_4", "k4"),
            ],
            server_url="https://kbtech-1.onrender.com",
        )

        self.assertEqual(reply, "")
        self.assertIn("401", error)
        self.assertEqual(send_alert.call_count, 2)
        last_call = send_alert.call_args_list[-1].kwargs
        self.assertEqual(last_call["alert_type"], "all_keys_expired")
        self.assertEqual(last_call["severity"], "CRITICAL")
        self.assertEqual(len(last_call["failed_keys"]), 4)


if __name__ == "__main__":
    unittest.main()
