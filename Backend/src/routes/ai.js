import crypto from "node:crypto";
import { Router } from "express";
import { authenticatedUserId, formatDateYYYYMMDD, toIsoOrNull } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { getRagStatus, resolveServerUrl, runRagChat } from "../rag/service.js";

const router = Router();

const GUEST_QUESTION_LIMIT = Number.parseInt(process.env.GUEST_CHAT_LIMIT || "5", 10) || 5;
const guestMemoryUsage = new Map();

const FISH_TOPIC_WORDS = [
  "fish", "fishing", "aquaculture", "aqua farm", "aquafarm", "farm",
  "farming", "pond", "disease", "diseases", "treatment", "symptom",
  "symptoms", "feed", "feeding", "water quality", "ph", "ammonia",
  "biofloc", "fingerling", "hatchery", "tilapia", "carp", "catfish",
  "shrimp", "rohu", "catla", "mrigal", "pangasius", "mortality",
  "oxygen", "aeration", "ras", "fcr", "ich", "fin rot", "eus",
];

const COMPANY_TOPIC_WORDS = [
  "kbtech", "kanan", "biotech", "kanan biotech", "private limited", "pvt",
  "company", "company profile", "director", "directors", "founder",
  "founders", "founded", "founding", "leadership", "mission", "history",
  "business", "services", "service", "team", "website", "websites", "page",
  "pages", "contact", "workspace", "account", "sign in", "sign up", "login", "register",
  "forgot password", "reset password", "otp", "faq", "faqs", "email",
  "medicine manufacturing", "fish doctor", "fish doctors", "doctor", "doctors",
  "arindam", "suchandra", "mondal", "arpan", "kaushik", "lokenath", "sayan",
  "partnership", "collaboration", "feedback",
];

const WEBSITE_OVERVIEW =
  "KBTech (full name: Kanan Biotech Private Limited) is an aquascience, fresh fish marketplace, and farm-management platform " +
  "established in 2021 by Arindam Mondal and led by directors Arindam Mondal and Suchandra Mondal. " +
  "YES — farmers can sell and buyers can buy fresh fish (Rohu, Catla, Tilapia, Prawn, Dry Fish), fingerlings, feed, medicine, and pond equipment directly from verified nearby farms.\n\n" +
  "Website & App Features:\n" +
  "• Fresh Fish Store Marketplace (/app & /community): Buy & sell fish directly with nearby GPS search, full product pages, cart, checkout, live order tracking, and Call/WhatsApp/SMS contact.\n" +
  "• Farm Management Season Hub (/app?tab=services): Track Water Application (Liming, Salt + KMnO4, Probiotic, Minerals, Sanitizer, Zeolite + Gas, Fertilization), Water Parameter (pH, Ammonia, Hardness), Sampling Details (ABW, Weight gain, SR, Biomass, Remarks), and Financial Account (Inputs vs Sales) with graphs & profit/loss.\n" +
  "• Your KBTech Assistant (/app?tab=ai) & AI Fish Doctor: EN/BN/HI voice + photo guidance, live nearby product links, and company help.\n" +
  "• Download App (/download): Install on Android, iOS & Windows (.exe) with live notifications.\n" +
  "• Home (/), About (/about), FAQs (/faqs), Contact (/contact — info@kananbiotech.com), Login/Register (OTP), Workspace (/workspace).";

const GUEST_LIMIT_MESSAGE =
  "You have used all 5 free questions. Please create an account or sign in first — " +
  "after that, you can continue asking me unlimited questions about KBTech " +
  "(Kanan Biotech Private Limited) and fish farming.";

const FISH_DOCTOR_REPLY =
  "Yes. KBTech (Kanan Biotech Private Limited) has fish doctors and fish-health experts available " +
  "to guide farmers on fish-health concerns and aquafarm management. To request direct " +
  "help, sign in and submit the Contact Us form with a valid email address and a " +
  "description of the concern (you can also mention Arindam Mondal); the website lists info@kananbiotech.com. " +
  "The assistant provides general information only and cannot diagnose individual fish or prescribe treatment.";

const FISH_HEALTH_PERSONAL_WORDS = new Set([
  "cure", "diagnose", "diagnosis", "disease", "diseases", "dose", "dosage",
  "ill", "medicine", "medicines", "my", "sick", "symptom", "symptoms",
  "treat", "treatment",
]);

const FISH_DOCTOR_SERVICE_WORDS = new Set([
  "available", "availability", "avilable", "company", "contact", "exist",
  "exists", "guide", "guidance", "have", "help", "kbtech", "offer",
  "offers", "provide", "service", "services",
]);

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTopic(text, topics) {
  return topics.some((topic) =>
    new RegExp(`(?<!\\w)${escapeRegex(topic)}(?!\\w)`, "i").test(text),
  );
}

function tokenizeLower(text) {
  return new Set(String(text || "").toLowerCase().match(/[a-z0-9]+/g) || []);
}

function hasAny(set, candidates) {
  for (const item of candidates) {
    if (set.has(item)) return true;
  }
  return false;
}

function mentionsFishHealthProfessional(message) {
  const words = tokenizeLower(message);
  return (
    (words.has("fish") && hasAny(words, ["doctor", "doctors", "vet", "vets", "veterinarian", "veterinarians"])) ||
    (words.has("fish") && words.has("health") && hasAny(words, ["expert", "experts", "specialist", "specialists"])) ||
    (words.has("aquatic") && hasAny(words, ["vet", "vets", "veterinarian", "veterinarians"]))
  );
}

function isFishDoctorServiceQuestion(message) {
  const words = tokenizeLower(message);
  if (!mentionsFishHealthProfessional(message) || hasAny(words, FISH_HEALTH_PERSONAL_WORDS)) {
    return false;
  }
  return words.size <= 4 || hasAny(words, FISH_DOCTOR_SERVICE_WORDS);
}

function isCompanyQuestion(message) {
  if (mentionsFishHealthProfessional(message)) {
    return isFishDoctorServiceQuestion(message);
  }
  return containsTopic(message, COMPANY_TOPIC_WORDS);
}

function isFishQuestion(message) {
  return containsTopic(message, FISH_TOPIC_WORDS);
}

export function resolveAnswerMode(message) {
  const company = isCompanyQuestion(message);
  const fish = isFishQuestion(message);
  if (company && !fish) return "company";
  if (fish && !company) return "aquaculture";
  return "general";
}

function publicCompanyReply() {
  return (
    WEBSITE_OVERVIEW +
    "\n\nFor direct fish-health guidance or partnerships, please sign in and use the Contact Us page " +
    "or email info@kananbiotech.com."
  );
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return (req.socket?.remoteAddress || req.ip || "unknown").trim() || "unknown";
}

function guestTrackerKey(req) {
  const rawGuestId = String(req.body?.guest_id ?? "").trim().slice(0, 120);
  if (rawGuestId) {
    const safeId = rawGuestId.replace(/[^a-zA-Z0-9_-]/g, "");
    if (safeId) return `gid:${safeId}`;
  }
  const ipHash = crypto.createHash("sha256").update(clientIp(req), "utf8").digest("hex").slice(0, 24);
  return `ip:${ipHash}`;
}

async function consumeGuestQuestion(trackerKey) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  try {
    const db = await getDatabase();
    const collection = db.collection("guest_chat_usage");
    const doc = await collection.findOne({ _id: trackerKey });
    const current = Number(doc?.count || 0);
    if (current >= GUEST_QUESTION_LIMIT) {
      return { allowed: false, count: current };
    }
    await collection.updateOne(
      { _id: trackerKey },
      {
        $inc: { count: 1 },
        $set: { updated_at: now, expires_at: expiresAt },
        $setOnInsert: { created_at: now },
      },
      { upsert: true },
    );
    return { allowed: true, count: current + 1 };
  } catch {
    const current = Number(guestMemoryUsage.get(trackerKey) || 0);
    if (current >= GUEST_QUESTION_LIMIT) {
      return { allowed: false, count: current };
    }
    guestMemoryUsage.set(trackerKey, current + 1);
    return { allowed: true, count: current + 1 };
  }
}

function guestQuotaPayload(usedCount) {
  return {
    guest_questions_used: usedCount,
    guest_questions_limit: GUEST_QUESTION_LIMIT,
    remaining_questions: Math.max(0, GUEST_QUESTION_LIMIT - usedCount),
  };
}

async function storeChatTurn(userId, userMessage, reply) {
  if (!userId) return;
  try {
    const db = await getDatabase();
    const now = new Date();
    await db.collection("chat_messages").insertMany([
      { user_id: String(userId), role: "user", content: userMessage, created_at: now },
      { user_id: String(userId), role: "assistant", content: reply, created_at: now },
    ]);
  } catch {
    // Non-fatal
  }
}

function getCurrentSeason() {
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 6) return "Summer";
  if (month >= 7 && month <= 10) return "Monsoon";
  return "Winter";
}

router.get("/status", async (_req, res) => {
  try {
    return res.json(await getRagStatus());
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

router.post("/chat", async (req, res) => {
  try {
    const userMessage = req.body?.message;
    let history = req.body?.history ?? [];
    const userId = await authenticatedUserId(req).catch(() => null);

    if (typeof userMessage !== "string" || !userMessage.trim()) {
      return res.status(400).json({ error: "Message is required" });
    }
    if (userMessage.length > 2000) {
      return res.status(400).json({ error: "Message must not exceed 2000 characters." });
    }
    if (!Array.isArray(history)) {
      return res.status(400).json({ error: "History must be a list." });
    }
    history = history.slice(-20);

    let extra = {};
    if (!userId) {
      const trackerKey = guestTrackerKey(req);
      const { allowed, count } = await consumeGuestQuestion(trackerKey);
      if (!allowed) {
        return res.json({
          reply: GUEST_LIMIT_MESSAGE,
          access: "sign_in_required",
          ...guestQuotaPayload(GUEST_QUESTION_LIMIT),
        });
      }
      extra = guestQuotaPayload(count);
    }

    if (isFishDoctorServiceQuestion(userMessage)) {
      await storeChatTurn(userId, userMessage, FISH_DOCTOR_REPLY);
      return res.json({
        reply: FISH_DOCTOR_REPLY,
        access: userId ? "member" : "public",
        ...extra,
      });
    }

    const rawLang = String(req.body?.language || "en").trim().toLowerCase();
    const language = rawLang === "bn" || rawLang === "hi" ? rawLang : "en";
    const answerMode = resolveAnswerMode(userMessage);

    try {
      const ragResult = await runRagChat({
        message: userMessage,
        history,
        userId,
        answerMode,
        language,
        serverUrl: resolveServerUrl(req),
      });
      if (ragResult.status !== 200) {
        if (answerMode === "company") {
          return res.json({
            reply: publicCompanyReply(),
            access: userId ? "member" : "public",
            ...extra,
          });
        }
        return res.status(ragResult.status).json({
          error:
            ragResult.body?.error ||
            "The AI assistant is temporarily unavailable. Please try again shortly.",
        });
      }
      const payload = {
        ...ragResult.body,
        access: userId ? "member" : "public",
        ...extra,
      };
      await storeChatTurn(userId, userMessage, payload.reply || "");
      return res.json(payload);
    } catch (ragErr) {
      if (answerMode === "company") {
        return res.json({
          reply: publicCompanyReply(),
          access: userId ? "member" : "public",
          ...extra,
        });
      }
      throw ragErr;
    }
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.get("/chat/history", async (req, res) => {
  const userId = req.query?.user_id;
  if (!userId) {
    return res.status(400).json({ error: "user_id is required" });
  }
  try {
    const db = await getDatabase();
    const records = await db
      .collection("chat_messages")
      .find({ user_id: String(userId) }, { projection: { _id: 0 } })
      .sort({ created_at: 1 })
      .limit(200)
      .toArray();
    return res.json({
      messages: records.map((item) => ({
        ...item,
        created_at: toIsoOrNull(item.created_at),
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: mongoErrorMessage(error) });
  }
});

router.delete("/chat/history/clear", async (req, res) => {
  const userId = req.query?.user_id;
  if (!userId) {
    return res.status(400).json({ error: "user_id is required" });
  }
  try {
    const db = await getDatabase();
    await db.collection("chat_messages").deleteMany({ user_id: String(userId) });
    return res.json({ status: "cleared" });
  } catch (error) {
    return res.status(500).json({ error: mongoErrorMessage(error) });
  }
});

router.get("/seasonal-advice", async (req, res) => {
  try {
    const season = getCurrentSeason();
    const query =
      `Act as an Aquaculture expert. Based on the current ${season} season, ` +
      "provide a list of exactly 3 common fish diseases. " +
      "Return ONLY a JSON object with this exact structure: " +
      '{"diseases": [{"name": "...", "description": "...", "severity": "High/Medium/Critical", ' +
      '"symptoms": ["...", "..."], "prevention": "...", "product": "..."}]}';

    const ragResult = await runRagChat({
      message: query,
      history: [],
      answerMode: "aquaculture",
      serverUrl: resolveServerUrl(req),
    });
    if (ragResult.status !== 200) {
      return res.status(ragResult.status).json({ error: ragResult.body?.error || "RAG Backend error" });
    }

    const ragData = ragResult.body;
    const replyText = String(ragData?.reply || "");
    const dateStr = formatDateYYYYMMDD();
    const db = await getDatabase();

    const jsonMatch = replyText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const structuredData = JSON.parse(jsonMatch[0]);
        const advice = { season, date: dateStr, ...structuredData };
        await db.collection("seasonal_disease_advice").updateOne(
          { date: advice.date, season },
          { $set: { ...advice, updated_at: new Date() } },
          { upsert: true },
        );
        return res.json(advice);
      } catch {
        // Fallback below
      }
    }

    const advice = {
      season,
      date: dateStr,
      advice_text: replyText,
      error: "Could not parse structured JSON from AI. Displaying raw advice.",
    };
    await db.collection("seasonal_disease_advice").updateOne(
      { date: advice.date, season },
      { $set: { ...advice, updated_at: new Date() } },
      { upsert: true },
    );
    return res.json(advice);
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

export default router;
