import { Router } from "express";
import { authenticatedUser, formatDateYYYYMMDD } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { fetchLiveWeather } from "../lib/weather.js";
import { resolveServerUrl } from "../rag/service.js";
import { AIVoiceGuideAssistant } from "../voice/assistant.js";
import {
  configuredGeminiKeyEntries as configuredVoiceKeyEntries,
  getGenerationModel as getVoiceGenerationModel,
  parseImageDataUrl,
} from "../voice/geminiVoice.js";
import {
  deleteChatSession,
  getChatSession,
  listChatSessions,
} from "../voice/memoryStore.js";
import { getMaleVoice, synthesizeMaleSpeech } from "../voice/tts.js";
import { serializeActivity } from "./dashboard.js";

const router = Router();
const assistant = new AIVoiceGuideAssistant();

export function voiceHealthPayload() {
  const endpoint = String(
    process.env["AI_VoiceAssistantDoctor_APP_SCRIPT_URL"] || process.env.APP_SCRIPT_URL || "",
  ).trim();
  const secret = String(
    process.env["AI_VoiceAssistantDoctor_APP_SCRIPT_SECRET"] ||
      process.env.APP_SCRIPT_SECRET ||
      "",
  ).trim();
  const adminEmail = String(
    process.env["AI_VoiceAssistantDoctor_ADMIN_EMAIL"] || process.env.ADMIN_EMAIL || "",
  ).trim();

  return {
    status: "ok",
    service: "AI-VoiceAssistantDoctor",
    company: "Kanan Biotech Private Limited",
    provider: "gemini",
    runtime: "node",
    generation_model: getVoiceGenerationModel(),
    configured_keys: configuredVoiceKeyEntries().length,
    alerts_configured: Boolean(endpoint && secret && adminEmail),
    mongodb_configured: Boolean(process.env.MONGODB_URI),
  };
}

router.get("/health", (_req, res) => res.json(voiceHealthPayload()));

router.post("/ask", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Please sign in to use the AI Voice Guide." });
    }

    const data = req.body || {};
    const rawQuestion = typeof data.question === "string" ? data.question.trim() : "";
    const rawImage =
      typeof data.image === "string"
        ? data.image.trim()
        : typeof data.image_data_url === "string"
          ? data.image_data_url.trim()
          : "";

    let imageData = null;
    if (rawImage) {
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
    const history = Array.isArray(data.history) ? data.history.slice(-6) : [];
    let weatherContext =
      data.weather && typeof data.weather === "object" && !Array.isArray(data.weather)
        ? data.weather
        : null;

    const db = await getDatabase();
    const todayDate = formatDateYYYYMMDD();
    const activitiesDocs = await db
      .collection("farmer_activities")
      .find({ user_id: user.id, date: todayDate })
      .sort({ created_at: -1 })
      .limit(12)
      .toArray();
    const activitiesContext = activitiesDocs.map(serializeActivity);

    if (!weatherContext) {
      try {
        weatherContext = await fetchLiveWeather({ city: "Kolkata,IN" });
      } catch {
        weatherContext = null;
      }
    }

    const rawSessionId = typeof data.session_id === "string" ? data.session_id.trim() : "";

    const result = await assistant.answer({
      db,
      userId: user.id,
      farmerName: user.name,
      question: rawQuestion,
      language,
      weatherContext,
      activitiesContext,
      history,
      imageData,
      sessionId: rawSessionId || null,
      serverUrl: resolveServerUrl(req),
    });
    result.farmer_name = user.name;

    // Keep internal Google Drive storage details private (hidden from end users).
    const {
      drive_upload: _driveUpload,
      fish_name: _fishName,
      disease_name: _diseaseName,
      has_disease: _hasDisease,
      is_fish_image: _isFishImage,
      ...publicPayload
    } = result;
    return res.json(publicPayload);
  } catch (err) {
    const msg = String(err?.message || err);
    const isOverload = /high demand|temporarily busy|unavailable|http 503|overloaded/i.test(msg);
    const isUpstream =
      isOverload || /gemini|voice response|no gemini|no voice gemini|quota|rate limit|http 429|http 5\d\d/i.test(msg);
    const status = isOverload ? 503 : isUpstream ? 502 : 500;
    return res.status(status).json({ error: isUpstream ? msg : mongoErrorMessage(err) });
  }
});

async function handleVoiceHistory(req, res) {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const db = await getDatabase();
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
    const publicItems = items.map(
      ({
        drive_file_url: _df,
        drive_folder_url: _dfo,
        drive_folder_name: _dfn,
        drive_status: _ds,
        fish_name: _fn,
        disease_name: _dn,
        has_disease: _hd,
        ...item
      }) => item,
    );
    return res.json({ items: publicItems });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
}

router.get("/history", handleVoiceHistory);
router.delete("/history", handleVoiceHistory);

router.get("/sessions/:sessionId", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const sessionId = String(req.params.sessionId || "").trim();
    if (!sessionId) return res.status(400).json({ error: "Session ID is required." });

    const db = await getDatabase();
    const session = await getChatSession(db, { userId: user.id, sessionId });
    if (!session) return res.status(404).json({ error: "Consultation session not found." });
    return res.json({ session });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.delete("/sessions/:sessionId", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const sessionId = String(req.params.sessionId || "").trim();
    if (!sessionId) return res.status(400).json({ error: "Session ID is required." });

    const db = await getDatabase();
    const deleted = await deleteChatSession(db, { userId: user.id, sessionId });
    return res.json({ status: deleted ? "deleted" : "not_found" });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.post("/tts", async (req, res) => {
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

export default router;
