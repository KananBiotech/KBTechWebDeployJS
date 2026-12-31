# KBTech integrated application (Node.js / Vercel)

All backend services (**Backend**, **RagBackendAI**, and **AI-VoiceAssistantDoctor**) are now merged into the single **`Backend`** folder running on **Node.js (ESM + Express)** on port **8000**.

## Local setup

1. Install dependencies:
   - `cd Backend && npm install`
   - `cd Frontend && pnpm.cmd install`
2. Configure `Backend/.env` (see `Backend/.env.example`):
   - Voice Assistant Gemini 5-key failover: `AI_VoiceAssistantDoctor_apiKey1` .. `AI_VoiceAssistantDoctor_apiKey5`
   - RAG AI Gemini 5-key failover: `RagBackendAI_apiKey1` .. `RagBackendAI_apiKey5`
   - MongoDB (`MONGODB_URI`, `RAG_MONGODB_URI`), OpenWeather, Apps Script, and Drive upload credentials.
3. Start the apps:
   - Unified Backend (`8000`): `cd Backend; npm run dev`
   - Frontend UI (`3000`): `cd Frontend; pnpm.cmd dev`

## Run tests

```bash
cd Backend
npm test
```

## Rebuild RAG vector index (if needed)

```bash
cd Backend
npm run build-index
```

## Deploy on Vercel

Deploy **`Backend`** as a single Vercel project (root directory `Backend`) and set its URL in `Frontend`'s `VITE_API_BASE_URL`. Copy the environment variables from `Backend/.env.example` into Vercel project settings.

## API contract

- `GET /`, `GET /health` — Unified health status (Main Backend + RAG + Voice)
- `POST /api/auth/signup/` — Create account (6-digit email OTP verification)
- `POST /api/auth/login/` — Sign in and return session token
- `GET /api/auth/me/` — Validate bearer token and return current user
- `POST /api/ai/chat/`, `GET /api/ai/status/`, `GET /api/ai/seasonal-advice/` — In-process RAG chat & advice
- `POST /api/chat/`, `GET /api/status/` — Direct RagBackendAI-compatible endpoints
- `GET /api/dashboard/weather/` — Live weather + pond advisories
- `GET|POST|PATCH|DELETE /api/dashboard/activities/` — Daily farmer activities
- `POST /api/voice/ask/`, `GET|DELETE /api/voice/history/`, `GET|DELETE /api/voice/sessions/:sessionId/`, `POST /api/voice/tts/`, `GET /api/voice/health/` — In-process AI-VoiceAssistantDoctor endpoints
- `/api/community/*` — Farmer marketplace endpoints
