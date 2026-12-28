import {
  buildFishDiseaseFolderName,
  isDiseaseRelatedQuery,
  logFishDiseaseUploadMetadata,
  normalizeDiseaseFolderName,
  normalizeFishName,
  uploadFishDiseaseImageToDrive,
} from "./driveUpload.js";
import { generateVoiceReply, getGenerationModel } from "./geminiVoice.js";
import {
  appendChatSessionTurn,
  bumpAskCount,
  findOtherUserStaticAnswers,
  findPreviousDayEntry,
  findTodayEntry,
  generateSessionId,
  pickRandomAnswer,
  recordQaEntry,
  sanitizeSessionId,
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

function formatWeatherCompact(weather) {
  if (!weather || typeof weather !== "object") return "Unavailable";
  const loc = weather.location || "Farm";
  const temp = weather.temperature_c != null ? `${Math.round(weather.temperature_c)}°C` : "?";
  return `${loc}, ${temp}, ${weather.condition || "Unknown"}, Humidity ${weather.humidity ?? "?"}%, Rain ${weather.rain_mm ?? 0}mm`;
}

function formatActivitiesCompact(activities) {
  if (!Array.isArray(activities) || !activities.length) return "None logged";
  return activities
    .slice(0, 5)
    .map((item) => `[${item.completed ? "Done" : "Pending"}] ${item.title}`)
    .join("; ");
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
    ? `\nRephrase freshly away from: """${String(rephraseFrom).slice(0, 260)}"""\n`
    : "";

  return (
    `You are KBTech Fish Doctor (Kanan Biotech Pvt. Ltd.), chatting with farmer ${farmerName} on ${dateStr}.\n` +
    `Reply ONLY in ${langInfo.name} (natural script for Bengali/Hindi).\n` +
    "Rules: Be warm, concise, and clear (2-4 short sentences, no tables/URLs). " +
    "Only answer aquaculture, fish farming/health, pond water, weather impact, daily tasks, and KBTech. " +
    "Redirect off-topic queries politely. For severe disease/mortality, advise isolating fish and consulting a local fisheries vet.\n" +
    rephraseInstruction +
    `Weather: ${formatWeatherCompact(weatherContext)}\n` +
    `Tasks: ${formatActivitiesCompact(activitiesContext)}`
  );
}

function buildVisionSystemPrompt({ farmerName, language, weatherContext }) {
  const langInfo = LANGUAGE_META[language];
  return (
    `You are KBTech Fish Doctor (Kanan Biotech Pvt. Ltd.), helping farmer ${farmerName}.\n` +
    `Weather: ${formatWeatherCompact(weatherContext)}\n` +
    `Analyze the uploaded image + user note for aquaculture/fish health. ` +
    `Respond in JSON ONLY with exact keys:\n` +
    `{"reply":"...","is_fish_image":true/false,"has_disease":true/false,"fish_name":"...","disease_name":"..."}\n` +
    `Rules:\n` +
    `- "reply": Helpful ChatGPT-style answer ONLY in ${langInfo.name} (under 90 words, crisp bullet points or short lines using \\n, no markdown tables). ` +
    `If fish disease is suspected, state likely issue, 2-3 immediate actions, and advise vet confirmation if severe. ` +
    `If healthy fish/pond/feed/equipment, give concise aquafarming advice. ` +
    `If NOT aquafarming/fish related, politely ask for a fish or pond photo and set is_fish_image=false, has_disease=false.\n` +
    `- "is_fish_image": true if image shows fish, shrimp/prawn, fry, gills, fins, or dead/sick fish.\n` +
    `- "has_disease": true ONLY if visible disease/injury/parasite symptoms OR user asks about a fish disease on a fish image.\n` +
    `- "fish_name": SHORT canonical English species name (e.g. "Rohu", "Catla", "Mrigal", "Tilapia", "Pangasius", "Magur", "Singi", "Pabda", "Common Carp", "Grass Carp", "Silver Carp", "Koi", "Tiger Prawn", "Vannamei Shrimp", "Golda Prawn", "Goldfish"), or "Unknown Fish" if unclear/not fish.\n` +
    `- "disease_name": SHORT canonical English name (e.g. "White Spot (Ich)", "Black Spot Disease", "Fin Rot and Tail Rot", "Epizootic Ulcerative Syndrome (EUS)", "Dropsy", "Gill Rot", "Fungal Infection", "Red Spot Disease", "Argulus (Fish Lice)"), or "" if no disease.`
  );
}

export function parseVisionJsonResponse(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    return { reply: "", is_fish_image: false, has_disease: false, fish_name: "", disease_name: "" };
  }

  // Strip optional markdown code fences
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const tryParse = (candidate) => {
    try {
      const obj = JSON.parse(candidate);
      if (obj && typeof obj === "object" && typeof obj.reply === "string") {
        return {
          reply: obj.reply.trim(),
          is_fish_image: Boolean(obj.is_fish_image),
          has_disease: Boolean(obj.has_disease),
          fish_name: String(obj.fish_name || "").trim(),
          disease_name: String(obj.disease_name || "").trim(),
        };
      }
    } catch {
      // Ignore parse failure
    }
    return null;
  };

  const direct = tryParse(stripped);
  if (direct) return direct;

  const firstBrace = stripped.indexOf("{");
  const lastBrace = stripped.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const sliced = tryParse(stripped.slice(firstBrace, lastBrace + 1));
    if (sliced) return sliced;
  }

  return {
    reply: stripped,
    is_fish_image: false,
    has_disease: false,
    fish_name: "",
    disease_name: "",
  };
}

function buildContents(history, question, imageData = null) {
  const contents = [];
  // Keep only the last 4 short text turns (never resend past images) to minimize API tokens.
  for (const msg of (history || []).slice(-4)) {
    if (!msg || typeof msg !== "object") continue;
    const text = String(msg.content || "").trim().slice(0, 240);
    if (!text) continue;
    const role = msg.role === "assistant" || msg.role === "model" ? "model" : "user";
    if (contents.length && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  const userParts = [{ text: question }];
  if (imageData && imageData.base64 && imageData.mimeType) {
    userParts.push({
      inlineData: {
        mimeType: imageData.mimeType,
        data: imageData.base64,
      },
    });
  }

  if (contents.length && contents[contents.length - 1].role === "user" && !imageData) {
    contents[contents.length - 1].parts[0].text += `\n${question}`;
  } else {
    contents.push({ role: "user", parts: userParts });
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
    imageData = null,
    sessionId = null,
    serverUrl = "",
    dateOverride = null,
  }) {
    const activeSessionId = sanitizeSessionId(sessionId) || generateSessionId();
    const cleanName = String(farmerName || "Farmer").trim().split("@")[0].slice(0, 60);
    const hasImage = Boolean(imageData && imageData.base64);
    const rawQuestion = String(question || "").trim();
    const cleanQuestion =
      rawQuestion ||
      (hasImage
        ? "Analyze this aquafarming photo. If it shows a fish disease, identify it and give quick treatment steps."
        : "");
    const lang = LANGUAGE_META[language] ? language : "en";
    const dateStr = dateOverride || todayStr();

    // 0. Multimodal Photo Analysis path (single low-token Gemini call + conditional Drive upload)
    if (hasImage) {
      const systemPrompt = buildVisionSystemPrompt({
        farmerName: cleanName,
        language: lang,
        weatherContext,
      });
      const contents = buildContents(history, cleanQuestion, imageData);
      const { reply: rawReply, error, usage, model: usedModel } = await generateVoiceReply({
        systemPrompt,
        contents,
        temperature: 0.25,
        maxOutputTokens: 380,
        responseMimeType: "application/json",
        mediaResolution: "MEDIA_RESOLUTION_LOW",
        serverUrl,
      });
      if (error || !rawReply) {
        throw new Error(error || "Could not analyze the uploaded image.");
      }

      const parsed = parseVisionJsonResponse(rawReply);
      const userAskedDisease = isDiseaseRelatedQuery(rawQuestion);
      const isFishImage = parsed.is_fish_image;
      const shouldUploadDisease = isFishImage && (parsed.has_disease || userAskedDisease);
      const fishName = shouldUploadDisease ? normalizeFishName(parsed.fish_name) : null;
      const diseaseName = shouldUploadDisease
        ? normalizeDiseaseFolderName(parsed.disease_name)
        : null;
      const folderName = shouldUploadDisease
        ? buildFishDiseaseFolderName(fishName, diseaseName)
        : null;

      let driveUpload = null;
      if (shouldUploadDisease) {
        driveUpload = await uploadFishDiseaseImageToDrive({
          imageBase64: imageData.base64,
          mimeType: imageData.mimeType,
          fishName,
          diseaseName,
          farmerName: cleanName,
          question: rawQuestion || cleanQuestion,
          language: lang,
        });
        await logFishDiseaseUploadMetadata(db, {
          userId,
          farmerName: cleanName,
          question: rawQuestion || cleanQuestion,
          language: lang,
          driveUpload,
        });
      }

      const historyQuestion = rawQuestion
        ? `[Photo] ${rawQuestion}`
        : "[Photo] Aquafarming photo analysis";
      const questionKey = `${normalizeQuestionKey(historyQuestion)}_${Date.now().toString(36)}`;
      const meta = await recordQaEntry(db, {
        userId,
        farmerName: cleanName,
        questionKey,
        questionText: historyQuestion,
        answerText: parsed.reply,
        language: lang,
        dateStr,
        questionType: "image_analysis",
        variationReason: shouldUploadDisease ? "fish_disease_photo" : "aqua_photo_analysis",
        extraMeta: {
          has_image: true,
          is_fish_image: isFishImage,
          has_disease: shouldUploadDisease,
          fish_name: fishName || null,
          disease_name: diseaseName || null,
          drive_folder_name: driveUpload?.folder_name || folderName || null,
          drive_status: driveUpload?.status || null,
          drive_file_url: driveUpload?.file_url || null,
          drive_folder_url: driveUpload?.folder_url || null,
        },
      });

      await appendChatSessionTurn(db, {
        sessionId: activeSessionId,
        userId,
        farmerName: cleanName,
        userText: historyQuestion,
        assistantText: parsed.reply,
        language: lang,
        dateStr,
        hasImage: true,
      });

      return {
        session_id: activeSessionId,
        reply: parsed.reply,
        language: lang,
        speech_lang: LANGUAGE_META[lang].speechLang,
        question_type: "image_analysis",
        cache_status: "vision_live",
        duplicate_prevented: false,
        is_fish_image: isFishImage,
        has_disease: shouldUploadDisease,
        fish_name: fishName || null,
        disease_name: diseaseName || null,
        drive_upload: driveUpload,
        usage,
        date: dateStr,
        ask_count: meta.ask_count,
        model: usedModel || getGenerationModel(),
      };
    }

    const questionKey = normalizeQuestionKey(cleanQuestion);
    const questionType = classifyQuestion(cleanQuestion);

    // 1. Domain guardrail: Aquascience & weather only.
    if (questionType === "off_topic") {
      const offTopicReply = LANGUAGE_META[lang].offTopic(cleanName);
      await appendChatSessionTurn(db, {
        sessionId: activeSessionId,
        userId,
        farmerName: cleanName,
        userText: cleanQuestion,
        assistantText: offTopicReply,
        language: lang,
        dateStr,
      });
      return {
        session_id: activeSessionId,
        reply: offTopicReply,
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
          await appendChatSessionTurn(db, {
            sessionId: activeSessionId,
            userId,
            farmerName: cleanName,
            userText: cleanQuestion,
            assistantText: chosen,
            language: lang,
            dateStr,
          });
          return {
            session_id: activeSessionId,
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
            await appendChatSessionTurn(db, {
              sessionId: activeSessionId,
              userId,
              farmerName: cleanName,
              userText: cleanQuestion,
              assistantText: chosen,
              language: lang,
              dateStr,
            });
            return {
              session_id: activeSessionId,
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
    const { reply, error, usage, model: usedModel } = await generateVoiceReply({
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

    await appendChatSessionTurn(db, {
      sessionId: activeSessionId,
      userId,
      farmerName: cleanName,
      userText: cleanQuestion,
      assistantText: reply,
      language: lang,
      dateStr,
    });

    return {
      session_id: activeSessionId,
      reply,
      language: lang,
      speech_lang: LANGUAGE_META[lang].speechLang,
      question_type: questionType,
      cache_status: variationReason,
      duplicate_prevented: meta.duplicate_prevented,
      usage,
      date: dateStr,
      ask_count: meta.ask_count,
      model: usedModel || getGenerationModel(),
    };
  }
}
