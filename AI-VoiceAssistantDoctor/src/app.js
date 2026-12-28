import express from "express";
import cors from "cors";
import { ObjectId } from "mongodb";
import { AIVoiceGuideAssistant } from "./genAI/assistant.js";
import { configuredGeminiKeyEntries, getGenerationModel, parseImageDataUrl } from "./genAI/geminiVoice.js";
import {
  deleteChatSession,
  getChatSession,
  listChatSessions,
  todayStr,
} from "./genAI/memoryStore.js";
import { getMaleVoice, synthesizeMaleSpeech } from "./genAI/tts.js";
import { getDatabase } from "./lib/mongo.js";

const app = express();
const assistant = new AIVoiceGuideAssistant();

app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Voice-Service-Secret"],
    exposedHeaders: ["X-TTS-Voice"],
  }),
);
app.use(express.json({ limit: "4mb" }));

async function resolveUser(req, body = {}) {
  const db = await getDatabase();

  // Trusted shared secret forwarded from main Backend.
  const internalSecret = String(process.env.VOICE_INTERNAL_SECRET || "").trim();
  const headerSecret = String(req.headers["x-voice-service-secret"] || "").trim();
  if (internalSecret && headerSecret === internalSecret && body.user_id) {
    return {
      user: {
        id: String(body.user_id),
        name: String(body.farmer_name || "Farmer").trim(),
      },
      db,
    };
  }

  // Otherwise verify Bearer session token directly against MongoDB.
  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (token) {
    const session = await db.collection("sessions").findOne({
      token,
      expires_at: { $gt: new Date() },
    });
    if (session) {
      const userId = session.user_id;
      let user = null;
      try {
        user = await db.collection("users").findOne({ _id: userId }, { projection: { password: 0 } });
      } catch {
        user = null;
      }
      if (!user && ObjectId.isValid(String(userId))) {
        try {
          user = await db
            .collection("users")
            .findOne({ _id: new ObjectId(String(userId)) }, { projection: { password: 0 } });
        } catch {
          user = null;
        }
      }
      const name =
        user?.name ||
        user?.full_name ||
        `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
        (user?.email ? String(user.email).split("@")[0] : "") ||
        "Farmer";
      return { user: { id: String(userId), name: String(name).trim() }, db };
    }
  }

  // Local dev fallback when VOICE_INTERNAL_SECRET is not set.
  if (!internalSecret && body.user_id) {
    return {
      user: {
        id: String(body.user_id),
        name: String(body.farmer_name || "Farmer").trim(),
      },
      db,
    };
  }

  return { user: null, db };
}

function resolveServerUrl(req) {
  const envUrl =
    process.env.VOICE_SERVER_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (envUrl) return envUrl.trim();
  const host = req.get("host");
  if (host) return `${req.protocol || "https"}://${host}`;
  return `http://127.0.0.1:${process.env.PORT || "8002"}`;
}

function healthPayload() {
  return {
    status: "ok",
    service: "AI-VoiceAssistantDoctor",
    company: "Kanan Biotech Private Limited",
    provider: "gemini",
    runtime: "node",
    generation_model: getGenerationModel(),
    configured_keys: configuredGeminiKeyEntries().length,
    alerts_configured: Boolean(
      process.env.APP_SCRIPT_URL && process.env.APP_SCRIPT_SECRET && process.env.ADMIN_EMAIL,
    ),
    mongodb_configured: Boolean(process.env.MONGODB_URI),
  };
}

app.get("/", (_req, res) => res.json(healthPayload()));
app.head("/", (_req, res) => res.status(200).end());
app.get("/health", (_req, res) => res.json(healthPayload()));
app.get("/favicon.ico", (_req, res) => res.status(204).end());

app.post("/api/voice/ask", async (req, res) => {
  const data = req.body || {};
  const rawQuestion = typeof data.question === "string" ? data.question.trim() : "";
  const rawImage = typeof data.image === "string" ? data.image : typeof data.image_data_url === "string" ? data.image_data_url : "";

  let imageData = null;
  if (rawImage.trim()) {
    try {
      imageData = parseImageDataUrl(rawImage);
    } catch (imgErr) {
      return res.status(400).json({ error: imgErr.message || "Invalid image upload." });
    }
  }

  if (!rawQuestion && !imageData) {
    return res.status(400).json({ error: "Please enter a question or upload a photo." });
  }
  if (rawQuestion.length > 1500) {
    return res.status(400).json({ error: "Question must not exceed 1500 characters." });
  }

  const rawLang = String(data.language || "en").trim().toLowerCase();
  const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";

  try {
    const { user, db } = await resolveUser(req, data);
    if (!user) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const weatherContext =
      data.weather && typeof data.weather === "object" && !Array.isArray(data.weather)
        ? data.weather
        : null;
    let activitiesContext = Array.isArray(data.activities) ? data.activities : null;
    const history = Array.isArray(data.history) ? data.history : [];

    if (activitiesContext === null) {
      const todayDate = todayStr();
      const actDocs = await db
        .collection("farmer_activities")
        .find({ user_id: user.id, date: todayDate })
        .sort({ created_at: -1 })
        .limit(12)
        .toArray();
      activitiesContext = actDocs.map((d) => ({
        title: d.title || "",
        category: d.category || "General",
        scheduled_time: d.scheduled_time || "",
        completed: Boolean(d.completed),
      }));
    }

    const result = await assistant.answer({
      db,
      userId: user.id,
      farmerName: user.name,
      question: rawQuestion,
      language,
      weatherContext,
      activitiesContext,
      history: history.slice(-6),
      imageData,
      sessionId: typeof data.session_id === "string" ? data.session_id : null,
      serverUrl: resolveServerUrl(req),
    });
    result.farmer_name = user.name;
    return res.json(result);
  } catch (err) {
    const msg = String(err?.message || err);
    const isOverload = /high demand|temporarily busy|unavailable|http 503|overloaded/i.test(msg);
    const isUpstream =
      isOverload || /gemini|voice response|no gemini|quota|rate limit|http 429|http 5\d\d/i.test(msg);
    const status = isOverload ? 503 : isUpstream ? 502 : 500;
    return res.status(status).json({ error: isUpstream ? msg : `Voice service error: ${msg}` });
  }
});

async function handleVoiceHistory(req, res) {
  try {
    const userIdParam = String(req.query?.user_id || "").trim();
    const { user, db } = await resolveUser(req, userIdParam ? { user_id: userIdParam } : {});
    if (!user) {
      return res.status(401).json({ error: "Authentication required." });
    }

    if (req.method === "DELETE") {
      await Promise.all([
        db.collection("voice_chat_sessions").deleteMany({ user_id: user.id }),
        db.collection("voice_qa_memory").deleteMany({ user_id: user.id }),
      ]);
      return res.json({ status: "cleared" });
    }

    const language = String(req.query?.language || "all").trim().toLowerCase();
    const parsedLimit = Number.parseInt(req.query?.limit || "40", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 40;

    const items = await listChatSessions(db, { userId: user.id, language, limit });
    return res.json({ items });
  } catch (err) {
    return res.status(500).json({ error: `Voice history error: ${err?.message || err}` });
  }
}

app.get("/api/voice/history", handleVoiceHistory);
app.delete("/api/voice/history", handleVoiceHistory);

app.get("/api/voice/sessions/:sessionId", async (req, res) => {
  try {
    const userIdParam = String(req.query?.user_id || "").trim();
    const { user, db } = await resolveUser(req, userIdParam ? { user_id: userIdParam } : {});
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const session = await getChatSession(db, {
      userId: user.id,
      sessionId: req.params.sessionId,
    });
    if (!session) return res.status(404).json({ error: "Consultation session not found." });
    return res.json({ session });
  } catch (err) {
    return res.status(500).json({ error: `Voice session error: ${err?.message || err}` });
  }
});

app.delete("/api/voice/sessions/:sessionId", async (req, res) => {
  try {
    const userIdParam = String(req.query?.user_id || "").trim();
    const { user, db } = await resolveUser(req, userIdParam ? { user_id: userIdParam } : {});
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const deleted = await deleteChatSession(db, {
      userId: user.id,
      sessionId: req.params.sessionId,
    });
    return res.json({ status: deleted ? "deleted" : "not_found" });
  } catch (err) {
    return res.status(500).json({ error: `Voice session delete error: ${err?.message || err}` });
  }
});

app.post("/api/voice/tts", async (req, res) => {
  const text = String(req.body?.text ?? "").trim();
  const rawLang = String(req.body?.language || "en").trim().toLowerCase();
  const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";
  if (!text) {
    return res.status(400).json({ error: "Text is required." });
  }

  try {
    const { buffer, contentType, voiceName } = await synthesizeMaleSpeech(text, language);
    res.set("Content-Type", contentType);
    res.set("X-TTS-Voice", voiceName);
    res.set("Cache-Control", "no-store");
    return res.send(buffer);
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg === "Text is required for voice synthesis.") {
      return res.status(400).json({ error: msg });
    }
    return res.status(502).json({
      error: `Voice synthesis failed (${getMaleVoice(language)}): ${msg}`,
    });
  }
});

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  console.error("[AI-VoiceAssistantDoctor Error]", err);
  return res.status(500).json({ error: "Internal server error." });
});

export default app;
