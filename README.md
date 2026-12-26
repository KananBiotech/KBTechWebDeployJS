# KBTech integrated application (Node.js / Vercel)

All three backend services (`Backend`, `RagBackendAI`, and `AI-VoiceAssistantDoctor`) run on **Node.js (ESM + Express)**, are ready to deploy as **3 separate Vercel projects**, and reuse the **exact same MongoDB databases** (including Django PBKDF2-SHA256 password hash compatibility and 768-dim Gemini RAG embeddings).

## Local setup

1. Install dependencies in each service:
   - `cd Backend && npm install`
   - `cd RagBackendAI && npm install`
   - `cd AI-VoiceAssistantDoctor && npm install`
2. Copy `.env.example` to `.env` in each folder and fill in your MongoDB, Gemini, OpenWeather, and Apps Script credentials.
3. Start the services:
   - RAG (`8001`): `cd RagBackendAI; npm run dev`
   - Voice (`8002`): `cd AI-VoiceAssistantDoctor; npm run dev`
   - Main API (`8000`): `cd Backend; npm run dev`
   - UI (`3000`): `cd Frontend; pnpm.cmd dev`

## Rebuild RAG vector index (if needed)

```bash
cd RagBackendAI
npm run build-index
```

## Deploy on Vercel

Create **3 separate Vercel projects**, setting each project's **Root Directory** to:
1. `RagBackendAI` -> copy its URL to `Backend`'s `RAG_BACKEND_URL`
2. `AI-VoiceAssistantDoctor` -> copy its URL to `Backend`'s `VOICE_BACKEND_URL`
3. `Backend` -> copy its URL to `Frontend`'s `VITE_API_BASE_URL`

Set the same environment variables from each folder's `.env.example` in the Vercel project settings.

## API contract

- `POST /api/auth/signup/` creates an account (6-digit email OTP verification)
- `POST /api/auth/login/` returns a session token
- `GET /api/auth/me/` validates the bearer token and returns the current user
- `POST /api/ai/chat/` forwards chat to `RagBackendAI` and persists authenticated history
- `GET /api/dashboard/weather/` returns live weather + pond advisories
- `GET|POST|PATCH|DELETE /api/dashboard/activities/` manages daily farmer activities
- `POST /api/voice/ask/`, `GET|DELETE /api/voice/history/`, `POST /api/voice/tts/` proxy to `AI-VoiceAssistantDoctor`
