import { generateVoiceReply, getGenerationModel } from "./geminiVoice.js";
import {
  bumpAskCount,
  findOtherUserStaticAnswers,
  findPreviousDayEntry,
  findTodayEntry,
  pickRandomAnswer,
  recordQaEntry,
  todayStr,
} from "./memoryStore.js";
import { classifyQuestion, normalizeQuestionKey } from "./questionClassifier.js";

const LANGUAGE_META = {
  en: {
    name: "English",
    speechLang: "en-IN",
    offTopic: (name) =>
      `${name}, I am your KBTech Aquascience Voice Guide. I can only help with ` +
      "fish farming, pond water quality, fish health, weather impact on aquaculture, " +
      "your daily farm activities, and KBTech (Kanan Biotech Private Limited). " +
      "Please ask an aquaculture or weather question!",
  },
  bn: {
    name: "Bengali (বাংলা)",
    speechLang: "bn-IN",
    offTopic: (name) =>
      `${name}, আমি আপনার KBTech অ্যাকোয়াসায়েন্স ভয়েস গাইড। আমি শুধুমাত্র মাছ চাষ, ` +
      "পুকুরের জলের মান, মাছের রোগ ও স্বাস্থ্য, আবহাওয়া ও মাছের ওপর তার প্রভাব, " +
      "আপনার দৈনন্দিন খামারের কাজ এবং KBTech (কানন বায়োটেক প্রাইভেট লিমিটেড) বিষয়ে " +
      "সাহায্য করতে পারি। দয়া করে মাছ চাষ বা আবহাওয়া সংক্রান্ত প্রশ্ন করুন!",
  },
  hi: {
    name: "Hindi (हिन्दी)",
    speechLang: "hi-IN",
    offTopic: (name) =>
      `${name}, मैं आपका KBTech एक्वासाइंस वॉइस गाइड हूँ। मैं केवल मछली पालन, ` +
      "तालाब के पानी की गुणवत्ता, मछलियों के स्वास्थ्य और रोग, मौसम का मत्स्य पालन पर प्रभाव, " +
      "आपके दैनिक फार्म कार्यों और KBTech (कानन बायोटेक प्राइवेट लिमिटेड) से जुड़े सवालों में " +
      "मदद कर सकता हूँ। कृपया मछली पालन या मौसम से जुड़ा सवाल पूछें!",
  },
};

function formatWeatherContext(weather) {
  if (!weather || typeof weather !== "object") {
    return "Live weather data is currently unavailable.";
  }
  const advisories = Array.isArray(weather.advisories) ? weather.advisories : [];
  const advText = advisories
    .filter((a) => a && typeof a === "object")
    .map((a) => `${a.title}: ${a.message}`)
    .join("; ");
  return (
    `Location: ${weather.location || "Farm location"}\n` +
    `Condition: ${weather.condition || "Unknown"}\n` +
    `Temperature: ${weather.temperature_c} °C (Feels like: ${weather.feels_like_c} °C)\n` +
    `Humidity: ${weather.humidity}%\n` +
    `Wind: ${weather.wind_kmh} km/h\n` +
    `Rainfall: ${weather.rain_mm} mm\n` +
    `Pond Advisories: ${advText || "Standard monitoring."}`
  );
}

function formatActivitiesContext(activities) {
  if (!Array.isArray(activities) || !activities.length) {
    return "No farmer activities logged yet for today.";
  }
  return activities
    .slice(0, 10)
    .map((item) => {
      const status = item.completed ? "Done" : "Pending";
      const timeLbl = item.scheduled_time ? ` at ${item.scheduled_time}` : "";
      return `- [${status}] ${item.title}${timeLbl} (${item.category || "General"})`;
    })
    .join("\n");
}

function buildSystemPrompt({
  farmerName,
  language,
  dateStr,
  weatherContext,
  activitiesContext,
  rephraseFrom = null,
}) {
  const langInfo = LANGUAGE_META[language];
  const rephraseInstruction = rephraseFrom
    ? "\nIMPORTANT REPHRASING RULE:\n" +
      "The user has heard a previous version of this answer before. " +
      "Provide a FRESH, DIFFERENTLY WORDED explanation with the EXACT SAME factual meaning " +
      "and practical guidance. Do NOT copy the previous wording verbatim.\n" +
      `Previous answer to rephrase away from:\n"""${rephraseFrom}"""\n`
    : "";

  return (
    "You are the official AI Voice Guide Doctor & Aquaculture Advisor for KBTech " +
    "(full legal name: Kanan Biotech Private Limited; directors: Arindam Mondal and Suchandra Mondal).\n" +
    `You are speaking LIVE with farmer **${farmerName}** on **${dateStr}**.\n` +
    `REQUIRED RESPONSE LANGUAGE: **${langInfo.name}**. Respond ENTIRELY in ${langInfo.name} ` +
    "(use natural spoken script for Bengali/Hindi — not transliterated English).\n\n" +
    "STRICT RULES:\n" +
    `1. Address ${farmerName} warmly by name naturally (short and friendly, suited for live voice playback).\n` +
    "2. ONLY answer aquascience, fish farming, pond management, water quality, fish disease/health, " +
    "live weather impact on fish ponds, farmer daily activities, and KBTech company topics.\n" +
    "3. Politely redirect any unrelated topic back to fish farming and weather.\n" +
    "4. Keep voice replies crisp, warm, and fast to listen to: 2–3 short natural sentences (under 55 words unless asked for more detail). " +
    "Avoid markdown tables, raw asterisks, or long URLs that sound bad when read aloud.\n" +
    "5. Use the live weather and today's activities below when relevant (especially for feeding, " +
    "oxygen/aeration, rain/lime/pH, and daily schedules).\n" +
    "6. For severe fish disease or mass mortality, advise isolating affected fish immediately and " +
    "consulting a local fisheries officer, aquatic veterinarian, or KBTech fish-health experts.\n" +
    `${rephraseInstruction}\n` +
    `[LIVE FARM WEATHER]\n${formatWeatherContext(weatherContext)}\n\n` +
    `[TODAY'S FARMER ACTIVITIES]\n${formatActivitiesContext(activitiesContext)}`
  );
}

function buildContents(history, question) {
  const contents = [];
  for (const msg of (history || []).slice(-8)) {
    if (!msg || typeof msg !== "object") continue;
    const text = String(msg.content || "").trim();
    if (!text) continue;
    const role = msg.role === "assistant" || msg.role === "model" ? "model" : "user";
    if (contents.length && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  if (contents.length && contents[contents.length - 1].role === "user") {
    contents[contents.length - 1].parts[0].text += `\n${question}`;
  } else {
    contents.push({ role: "user", parts: [{ text: question }] });
  }
  while (contents.length && contents[0].role === "model") {
    contents.shift();
  }
  return contents;
}

export class AIVoiceGuideAssistant {
  async answer({
    db,
    userId,
    farmerName,
    question,
    language = "en",
    weatherContext = null,
    activitiesContext = null,
    history = [],
    serverUrl = "",
    dateOverride = null,
  }) {
    const cleanName = String(farmerName || "Farmer").trim().split("@")[0].slice(0, 60);
    const cleanQuestion = String(question || "").trim();
    const lang = LANGUAGE_META[language] ? language : "en";
    const dateStr = dateOverride || todayStr();
    const questionKey = normalizeQuestionKey(cleanQuestion);
    const questionType = classifyQuestion(cleanQuestion);

    // 1. Domain guardrail: Aquascience & weather only.
    if (questionType === "off_topic") {
      return {
        reply: LANGUAGE_META[lang].offTopic(cleanName),
        language: lang,
        speech_lang: LANGUAGE_META[lang].speechLang,
        question_type: "off_topic",
        cache_status: "off_topic_redirect",
        duplicate_prevented: false,
        date: dateStr,
        ask_count: 0,
        model: getGenerationModel(),
      };
    }

    let rephraseFrom = null;
    let previousDateRef = null;
    let variationReason = "fresh_generated";

    // 2. Check DB FIRST before answering.
    const todayDoc = await findTodayEntry(db, { userId, questionKey, language: lang, dateStr });

    if (questionType === "static") {
      if (todayDoc) {
        const variations = (todayDoc.answer_variations || []).filter(Boolean);
        const useCached = variations.length > 0 && (variations.length >= 3 || Math.random() < 0.55);
        if (useCached) {
          const chosen = pickRandomAnswer(variations);
          const askCount = await bumpAskCount(db, todayDoc._id, chosen);
          return {
            reply: chosen,
            language: lang,
            speech_lang: LANGUAGE_META[lang].speechLang,
            question_type: questionType,
            cache_status: "same_day_reused_random",
            duplicate_prevented: true,
            date: dateStr,
            ask_count: askCount,
            model: getGenerationModel(),
          };
        }
        rephraseFrom = todayDoc.latest_answer || (variations.length ? variations[variations.length - 1] : null);
        variationReason = "same_day_fresh_variation";
      } else {
        const prevDoc = await findPreviousDayEntry(db, {
          userId,
          questionKey,
          language: lang,
          todayDate: dateStr,
        });
        if (prevDoc) {
          rephraseFrom = prevDoc.latest_answer;
          previousDateRef = prevDoc.date;
          variationReason = "next_day_rephrased";
        } else {
          const otherAnswers = await findOtherUserStaticAnswers(db, {
            userId,
            questionKey,
            language: lang,
          });
          if (otherAnswers.length && Math.random() < 0.45) {
            const chosen = pickRandomAnswer(otherAnswers);
            const meta = await recordQaEntry(db, {
              userId,
              farmerName: cleanName,
              questionKey,
              questionText: cleanQuestion,
              answerText: chosen,
              language: lang,
              dateStr,
              questionType,
              variationReason: "cross_user_random",
            });
            return {
              reply: chosen,
              language: lang,
              speech_lang: LANGUAGE_META[lang].speechLang,
              question_type: questionType,
              cache_status: "cross_user_random",
              duplicate_prevented: meta.duplicate_prevented,
              date: dateStr,
              ask_count: meta.ask_count,
              model: getGenerationModel(),
            };
          }
        }
      }
    } else {
      variationReason = `${questionType}_live_verified`;
    }

    // 3. Generate live reply via Gemini with 4-key failover.
    const systemPrompt = buildSystemPrompt({
      farmerName: cleanName,
      language: lang,
      dateStr,
      weatherContext,
      activitiesContext,
      rephraseFrom,
    });
    const contents = buildContents(history, cleanQuestion);
    const { reply, error } = await generateVoiceReply({
      systemPrompt,
      contents,
      temperature: rephraseFrom ? 0.6 : 0.35,
      serverUrl,
    });
    if (error || !reply) {
      throw new Error(error || "Could not generate voice response.");
    }

    // 4. Save/update deduplicated record in MongoDB.
    const meta = await recordQaEntry(db, {
      userId,
      farmerName: cleanName,
      questionKey,
      questionText: cleanQuestion,
      answerText: reply,
      language: lang,
      dateStr,
      questionType,
      variationReason,
      previousDateRef,
    });

    return {
      reply,
      language: lang,
      speech_lang: LANGUAGE_META[lang].speechLang,
      question_type: questionType,
      cache_status: variationReason,
      duplicate_prevented: meta.duplicate_prevented,
      date: dateStr,
      ask_count: meta.ask_count,
      model: getGenerationModel(),
    };
  }
}
