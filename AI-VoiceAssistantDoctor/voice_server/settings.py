"""Settings for the standalone AI-VoiceAssistantDoctor backend (port 8002)."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
# Strictly load ONLY AI-VoiceAssistantDoctor/.env
load_dotenv(BASE_DIR / ".env", override=False)

SECRET_KEY = os.getenv(
    "SECRET_KEY",
    "django-insecure-kbtech-voice-assistant-change-in-production",
)
DEBUG = os.getenv("DEBUG", "True").lower() in ("true", "1", "yes")
ALLOWED_HOSTS = ["*"]

INSTALLED_APPS = [
    "django.contrib.contenttypes",
]

MIDDLEWARE = [
    "voice_server.middleware.SimpleCorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "voice_server.urls"
WSGI_APPLICATION = "voice_server.wsgi.application"
ASGI_APPLICATION = "voice_server.asgi.application"

# MongoDB is used directly via pymongo (no SQLite tables required).
DATABASES = {}

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = False
USE_TZ = True

APPEND_SLASH = False
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
