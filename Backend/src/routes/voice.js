import { Router } from "express";
import { authenticatedUser, formatDateYYYYMMDD, toIsoOrNull } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { fetchLiveWeather } from "../lib/weather.js";
import { serializeActivity } from "./dashboard.js";

const router = Router();

function voiceBackendUrl() {
  const raw = (process.env.VOICE_BACKEND_URL || "http://127.0.0.1:8002").replace(/\/+$/, "");
  // Avoid Node/Windows IPv6 ::1 vs 0.0.0.0 mismatch for local development.
  return raw.replace(/^http:\/\/localhost(?=[:/]|$)/i, "http://127.0.0.1");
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

    const rawQuestion = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    const rawImage =
      typeof req.body?.image === "string"
        ? req.body.image.trim()
        : typeof req.body?.image_data_url === "string"
          ? req.body.image_data_url.trim()
          : "";

    if (!rawQuestion && !rawImage) {
      return res.status(400).json({ error: "Please enter a question or upload a photo." });
    }
    if (rawQuestion.length > 1500) {
      return res.status(400).json({ error: "Question must not exceed 1500 characters." });
    }
    if (rawImage) {
      if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(rawImage)) {
        return res.status(400).json({ error: "Only JPG, PNG, or WebP images are supported." });
      }
      if (rawImage.length > 1_600_000) {
        return res.status(400).json({ error: "Image is too large. Please upload a smaller photo." });
      }
    }

    const rawLang = String(req.body?.language || "en").trim().toLowerCase();
    const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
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

    const rawSessionId = typeof req.body?.session_id === "string" ? req.body.session_id.trim() : "";

    const upstream = await fetchWithTimeout(
      `${voiceUrl}/api/voice/ask/`,
      {
        method: "POST",
        headers: voiceHeaders(req),
        body: JSON.stringify({
          user_id: user.id,
          farmer_name: user.name,
          question: rawQuestion,
          language,
          weather: weatherContext,
          activities: activitiesContext,
          history,
          ...(rawSessionId ? { session_id: rawSessionId } : {}),
          ...(rawImage ? { image: rawImage } : {}),
        }),
      },
      rawImage ? 90000 : 60000,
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
    // Keep internal Google Drive storage details private (hidden from end users).
    const {
      drive_upload: _driveUpload,
      fish_name: _fishName,
      disease_name: _diseaseName,
      has_disease: _hasDisease,
      is_fish_image: _isFishImage,
      ...publicPayload
    } = payload;
    return res.json(publicPayload);
  } catch (err) {
    if (err?.name === "AbortError") {
      return res.status(504).json({
        error: "Fish Doctor took too long to respond. Please try again in a moment.",
      });
    }
    if (err?.cause?.code || /fetch failed/i.test(err?.message || "")) {
      return res.status(502).json({
        error: `Fish Doctor voice server (${voiceUrl}) is unreachable. Please make sure AI-VoiceAssistantDoctor is running on port 8002.`,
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
    if (Array.isArray(payload.items)) {
      payload.items = payload.items.map(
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
    }
    return res.json(payload);
  } catch (err) {
    // Graceful MongoDB fallback when standalone voice server is unreachable.
    if (user) {
      try {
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
        const query = { user_id: user.id };
        if (language === "en" || language === "bn" || language === "hi") {
          query.language = language;
        }
        const docs = await db
          .collection("voice_chat_sessions")
          .find(query, { projection: { messages: 0 } })
          .sort({ updated_at: -1 })
          .limit(limit)
          .toArray();
        const items = docs.map((d) => ({
          id: d.session_id || String(d._id),
          session_id: d.session_id || String(d._id),
          title: d.title || "Fish Doctor Consultation",
          question: d.title || "Fish Doctor Consultation",
          answer: d.last_message || "",
          language: d.language || "en",
          date: d.date || "",
          message_count: Number(d.message_count || 0),
          has_image: Boolean(d.has_image),
          is_legacy: false,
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

async function handleVoiceSession(req, res) {
  let user = null;
  const sessionId = String(req.params.sessionId || "").trim();
  try {
    user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!sessionId) return res.status(400).json({ error: "Session ID is required." });

    const voiceUrl = voiceBackendUrl();
    const qs = new URLSearchParams({ user_id: user.id });
    const upstream = await fetchWithTimeout(
      `${voiceUrl}/api/voice/sessions/${encodeURIComponent(sessionId)}/?${qs}`,
      { method: req.method, headers: voiceHeaders(req) },
      15000,
    );
    const contentType = upstream.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await upstream.json().catch(() => ({}))
      : {};
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: payload.error || "Consultation session error.",
      });
    }
    return res.json(payload);
  } catch (err) {
    if (user && sessionId) {
      try {
        const db = await getDatabase();
        if (req.method === "DELETE") {
          if (sessionId.startsWith("legacy-")) {
            await db
              .collection("voice_qa_memory")
              .deleteMany({ user_id: user.id, date: sessionId.slice("legacy-".length) });
          } else {
            await db.collection("voice_chat_sessions").deleteOne({ session_id: sessionId, user_id: user.id });
          }
          return res.json({ status: "deleted" });
        }
        if (sessionId.startsWith("legacy-")) {
          const dateKey = sessionId.slice("legacy-".length);
          const docs = await db
            .collection("voice_qa_memory")
            .find({ user_id: user.id, date: dateKey })
            .sort({ created_at: 1, updated_at: 1 })
            .limit(60)
            .toArray();
          if (!docs.length) return res.status(404).json({ error: "Consultation session not found." });
          const messages = [];
          for (const row of docs) {
            messages.push({
              id: `${String(row._id)}-u`,
              role: "user",
              content: String(row.question_text || "").trim(),
              language: row.language || "en",
              ...(row.has_image ? { has_image: true } : {}),
              created_at: toIsoOrNull(row.created_at),
            });
            messages.push({
              id: `${String(row._id)}-a`,
              role: "assistant",
              content: String(row.latest_answer || "").trim(),
              language: row.language || "en",
              created_at: toIsoOrNull(row.updated_at),
            });
          }
          return res.json({
            session: {
              id: sessionId,
              session_id: sessionId,
              title: String(docs[0]?.question_text || "Fish Doctor Consultation").slice(0, 72),
              language: docs[docs.length - 1]?.language || "en",
              date: dateKey,
              has_image: docs.some((x) => Boolean(x.has_image)),
              message_count: messages.length,
              is_legacy: true,
              messages,
            },
          });
        }
        const doc = await db.collection("voice_chat_sessions").findOne({ session_id: sessionId, user_id: user.id });
        if (!doc) return res.status(404).json({ error: "Consultation session not found." });
        return res.json({
          session: {
            id: doc.session_id,
            session_id: doc.session_id,
            title: doc.title || "Fish Doctor Consultation",
            language: doc.language || "en",
            date: doc.date || "",
            has_image: Boolean(doc.has_image),
            message_count: Number(doc.message_count || (doc.messages?.length || 0)),
            messages: Array.isArray(doc.messages) ? doc.messages : [],
          },
        });
      } catch (dbErr) {
        return res.status(500).json({ error: mongoErrorMessage(dbErr) });
      }
    }
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
}

router.get("/sessions/:sessionId", handleVoiceSession);
router.delete("/sessions/:sessionId", handleVoiceSession);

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
