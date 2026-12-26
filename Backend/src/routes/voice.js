import { Router } from "express";
import { authenticatedUser, formatDateYYYYMMDD, toIsoOrNull } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { fetchLiveWeather } from "../lib/weather.js";
import { serializeActivity } from "./dashboard.js";

const router = Router();

function voiceBackendUrl() {
  return (process.env.VOICE_BACKEND_URL || "http://127.0.0.1:8002").replace(/\/+$/, "");
}

function voiceHeaders(req) {
  const headers = { "Content-Type": "application/json" };
  const auth = String(req.headers.authorization || "").trim();
  if (auth) headers.Authorization = auth;
  const secret = String(process.env.VOICE_INTERNAL_SECRET || "").trim();
  if (secret) headers["X-Voice-Service-Secret"] = secret;
  return headers;
}

async function fetchWithTimeout(url, options, timeoutMs = 45000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

router.post("/ask", async (req, res) => {
  const voiceUrl = voiceBackendUrl();
  try {
    const user = await authenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Please sign in to use the AI Voice Guide." });
    }

    const question = req.body?.question;
    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({ error: "Question is required." });
    }
    if (question.length > 1500) {
      return res.status(400).json({ error: "Question must not exceed 1500 characters." });
    }

    const rawLang = String(req.body?.language || "en").trim().toLowerCase();
    const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
    let weatherContext =
      req.body?.weather && typeof req.body.weather === "object" && !Array.isArray(req.body.weather)
        ? req.body.weather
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

    const upstream = await fetchWithTimeout(
      `${voiceUrl}/api/voice/ask/`,
      {
        method: "POST",
        headers: voiceHeaders(req),
        body: JSON.stringify({
          user_id: user.id,
          farmer_name: user.name,
          question: question.trim(),
          language,
          weather: weatherContext,
          activities: activitiesContext,
          history,
        }),
      },
      45000,
    );

    const contentType = upstream.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await upstream.json().catch(() => ({}))
      : {};
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: payload.error || "AI Voice Assistant backend error.",
      });
    }
    return res.json(payload);
  } catch (err) {
    if (err?.name === "AbortError" || err?.cause?.code || /fetch failed/i.test(err?.message || "")) {
      return res.status(502).json({
        error: `Fish Doctor voice server (${voiceUrl}) is unreachable. Please try again in a moment.`,
      });
    }
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

async function handleVoiceHistory(req, res) {
  let user = null;
  try {
    user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const voiceUrl = voiceBackendUrl();
    const headers = voiceHeaders(req);
    let upstream;
    if (req.method === "DELETE") {
      const qs = new URLSearchParams({ user_id: user.id });
      upstream = await fetchWithTimeout(
        `${voiceUrl}/api/voice/history/?${qs}`,
        { method: "DELETE", headers },
        15000,
      );
    } else {
      const qs = new URLSearchParams({
        user_id: user.id,
        language: String(req.query?.language || "all"),
        limit: String(req.query?.limit || "40"),
      });
      upstream = await fetchWithTimeout(
        `${voiceUrl}/api/voice/history/?${qs}`,
        { method: "GET", headers },
        15000,
      );
    }

    const contentType = upstream.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await upstream.json().catch(() => ({}))
      : {};
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: payload.error || "AI Voice history service error.",
      });
    }
    return res.json(payload);
  } catch (err) {
    // Graceful MongoDB fallback when standalone voice server is unreachable.
    if (user) {
      try {
        const db = await getDatabase();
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
          updated_at: toIsoOrNull(d.updated_at),
        }));
        return res.json({ items });
      } catch (dbErr) {
        return res.status(500).json({ error: mongoErrorMessage(dbErr) });
      }
    }
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
}

router.get("/history", handleVoiceHistory);
router.delete("/history", handleVoiceHistory);

router.post("/tts", async (req, res) => {
  try {
    const text = String(req.body?.text ?? "").trim();
    const rawLang = String(req.body?.language || "en").trim().toLowerCase();
    const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";
    if (!text) {
      return res.status(400).json({ error: "Text is required." });
    }

    const upstream = await fetchWithTimeout(
      `${voiceBackendUrl()}/api/voice/tts/`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }),
      },
      30000,
    );
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: "Voice synthesis unavailable." });
    }

    const contentType = upstream.headers.get("content-type") || "audio/wav";
    const voiceHeader = upstream.headers.get("x-tts-voice");
    const buffer = Buffer.from(await upstream.arrayBuffer());

    res.set("Content-Type", contentType);
    if (voiceHeader) res.set("X-TTS-Voice", voiceHeader);
    res.set("Cache-Control", "no-store");
    return res.send(buffer);
  } catch (err) {
    if (err?.name === "AbortError" || err?.cause?.code || /fetch failed/i.test(err?.message || "")) {
      return res.status(502).json({
        error: "AI Voice Assistant server (port 8002) is unreachable.",
      });
    }
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

export default router;
