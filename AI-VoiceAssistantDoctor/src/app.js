import express from "express";
import cors from "cors";
import { ObjectId } from "mongodb";
import { AIVoiceGuideAssistant } from "./genAI/assistant.js";
import { configuredGeminiKeyEntries, getGenerationModel } from "./genAI/geminiVoice.js";
import { todayStr } from "./genAI/memoryStore.js";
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
app.use(express.json({ limit: "2mb" }));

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
  const question = data.question;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ error: "Question is required." });
  }
  if (question.length > 1500) {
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
      question: question.trim(),
      language,
      weatherContext,
      activitiesContext,
      history: history.slice(-10),
      serverUrl: resolveServerUrl(req),
    });
    result.farmer_name = user.name;
    return res.json(result);
  } catch (err) {
    const msg = String(err?.message || err);
    const status = /gemini|voice response|no gemini/i.test(msg) ? 502 : 500;
    return res.status(status).json({ error: status === 502 ? msg : `Voice service error: ${msg}` });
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
      await db.collection("voice_qa_memory").deleteMany({ user_id: user.id });
      return res.json({ status: "cleared" });
    }

    const language = String(req.query?.language || "all").trim().toLowerCase();
    const parsedLimit = Number.parseInt(req.query?.limit || "40", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 40;

    const query = { user_id: user.id };
    if (language === "en" || language === "bn" || language === "hi") {
      query.language = language;
    }

    const docs = await db
      .collection("voice_qa_memory")
      .find(query)
      .sort({ updated_at: -1 })
      .limit(limit)
      .toArray();

    const items = docs.map((d) => ({
      id: String(d._id),
      question: d.question_text || "",
      answer: d.latest_answer || "",
      language: d.language || "en",
      date: d.date || "",
      question_type: d.question_type || "static",
      variation_reason: d.variation_reason || "",
      variations_count: Array.isArray(d.answer_variations) ? d.answer_variations.length : 0,
      ask_count: Number(d.ask_count || 1),
      updated_at: d.updated_at ? new Date(d.updated_at).toISOString() : null,
    }));
    return res.json({ items });
  } catch (err) {
    return res.status(500).json({ error: `Voice history error: ${err?.message || err}` });
  }
}

app.get("/api/voice/history", handleVoiceHistory);
app.delete("/api/voice/history", handleVoiceHistory);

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
