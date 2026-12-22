from django.urls import path
from .views import favicon, health_check, voice_ask, voice_history, voice_tts

urlpatterns = [
    path("", health_check, name="health"),
    path("favicon.ico", favicon, name="favicon"),
    path("health/", health_check, name="health_explicit"),
    path("api/voice/ask", voice_ask, name="voice_ask_no_slash"),
    path("api/voice/ask/", voice_ask, name="voice_ask"),
    path("api/voice/history", voice_history, name="voice_history_no_slash"),
    path("api/voice/history/", voice_history, name="voice_history"),
    path("api/voice/tts", voice_tts, name="voice_tts_no_slash"),
    path("api/voice/tts/", voice_tts, name="voice_tts"),
]
