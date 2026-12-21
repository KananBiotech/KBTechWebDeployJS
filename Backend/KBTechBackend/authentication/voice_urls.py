from django.urls import path
from .dashboard_views import voice_ask, voice_history, voice_tts

urlpatterns = [
    path("ask/", voice_ask, name="voice_ask"),
    path("history/", voice_history, name="voice_history"),
    path("tts/", voice_tts, name="voice_tts"),
]
