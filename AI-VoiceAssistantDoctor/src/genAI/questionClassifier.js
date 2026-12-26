import crypto from "node:crypto";

const AQUA_KEYWORDS = [
  // English
  "fish", "fishing", "aqua", "aquaculture", "aquafarm", "aquafarming",
  "aquascience", "pond", "tank", "water", "oxygen", "do", "ph", "ammonia",
  "nitrite", "nitrate", "alkalinity", "salinity", "hardness", "turbidity",
  "plankton", "algae", "lime", "zeolite", "probiotic", "probiotics",
  "biofloc", "ras", "aerator", "aeration", "feed", "feeding", "pellet",
  "fcr", "fingerling", "fry", "spawn", "hatchery", "stocking", "density",
  "harvest", "harvesting", "mortality", "dead", "dying", "disease",
  "symptom", "symptoms", "treatment", "medicine", "ulcer", "eus", "ich",
  "white spot", "fin rot", "tail rot", "dropsy", "gill", "parasite",
  "fungus", "bacterial", "viral", "rohu", "rui", "catla", "katla",
  "mrigal", "tilapia", "pangasius", "catfish", "magur", "singi", "shrimp",
  "prawn", "carp", "weather", "rain", "rainfall", "monsoon", "summer",
  "winter", "temperature", "temp", "humidity", "wind", "storm", "cyclone",
  "cloud", "cloudy", "sunny", "heat", "cold", "forecast", "climate",
  "season", "farm", "farmer", "farming", "activity", "activities", "task",
  "tasks", "schedule", "checklist", "today", "morning", "evening",
  "night", "kbtech", "kanan", "biotech", "director", "arindam", "suchandra",
  "doctor", "vet", "veterinarian", "expert", "contact", "dashboard",
  "hello", "hi", "hey", "namaste", "namaskar", "good morning",
  "good afternoon", "good evening", "help", "guide", "thanks", "thank you",
  "who am i", "my name",
  // Bengali
  "মাছ", "পুকুর", "জল", "অক্সিজেন", "পিএইচ", "অ্যামোনিয়া", "চুন", "খাবার",
  "ফিড", "রোগ", "অসুখ", "ওষুধ", "মারা", "বৃষ্টি", "আবহাওয়া", "তাপমাত্রা",
  "গরম", "ঠান্ডা", "বর্ষা", "শীত", "গ্রীষ্ম", "বাতাস", "ঝড়", "পূর্বাভাস",
  "চাষ", "মাছচাষ", "অ্যাকোয়াকালচার", "পোনা", "রুই", "কাতলা", "মৃগেল",
  "তেলাপিয়া", "পাঙ্গাস", "মাগুর", "শিং", "চিংড়ি", "বায়োফ্লক", "প্রোবায়োটিক",
  "এয়ারেটর", "কাজ", "তালিকা", "আজ", "আজকের", "এখন", "সকাল", "সন্ধ্যা",
  "রাত", "ডাক্তার", "কেবিটেক", "কানন", "বায়োটেক", "নমস্কার", "হ্যালো",
  "আমার নাম", "ধন্যবাদ", "সাহায্য", "পরামর্শ", "মজুদ", "উৎপাদন", "পানির",
  // Hindi
  "मछली", "तालाब", "पानी", "ऑक्सीजन", "पीएच", "अमोनिया", "चूना", "दाना",
  "खाना", "चारा", "बीमारी", "रोग", "दवा", "उपचार", "मर", "बारिश", "मौसम",
  "तापमान", "गर्मी", "ठंड", "सर्दी", "मानसून", "बरसात", "हवा", "तूफान",
  "पूर्वानुमान", "खेती", "मत्स्य", "पालन", "बीज", "रोहू", "कतला", "मृगल",
  "तिलापिया", "पंगासियस", "मांगुर", "झींगा", "बायोफ्लॉक", "प्रोबायोटिक",
  "एयरेटर", "काम", "गतिविधि", "आज", "अभी", "सुबह", "शाम", "रात",
  "डॉक्टर", "केबीटेक", "कानन", "बायोटेक", "नमस्ते", "हेलो", "मेरा नाम",
  "धन्यवाद", "मदद", "सलाह", "जलवायु", "नमी",
];

const DAILY_DYNAMIC_MARKERS = [
  // English
  "weather", "forecast", "rain", "raining", "rainfall", "temperature", "temp",
  "humidity", "wind", "storm", "cyclone", "cloud", "cloudy", "sunny",
  "today", "todays", "tonight", "tomorrow", "right now", "now", "currently",
  "current", "this morning", "this afternoon", "this evening", "this week",
  "outside", "live", "climate", "daily", "latest", "recent", "should i feed now",
  "should i run aerator", "sunrise", "sunset", "pressure",
  // Bengali
  "আবহাওয়া", "পূর্বাভাস", "বৃষ্টি", "তাপমাত্রা", "আজ", "আজকের", "এখন",
  "বর্তমান", "আগামীকাল", "সকালে", "সন্ধ্যায়", "রাতে", "বাতাস", "ঝড়", "আর্দ্রতা",
  // Hindi
  "मौसम", "पूर्वानुमान", "बारिश", "तापमान", "आज", "अभी", "कल", "वर्तमान",
  "सुबह", "शाम", "रात", "हवा", "तूफान", "नमी", "धूप", "बादल",
];

const SESSION_DYNAMIC_MARKERS = [
  // English
  "hello", "hi", "hey", "namaste", "namaskar", "good morning",
  "good afternoon", "good evening", "my name", "who am i", "my task",
  "my tasks", "my activity", "my activities", "my checklist", "my farm",
  "pending", "completed", "what should i do next", "next step",
  "explain again", "tell me more", "more detail", "in short", "summarize",
  "repeat", "that", "this", "it",
  // Bengali
  "নমস্কার", "হ্যালো", "হাই", "আমার নাম", "আমার কাজ", "পরের কাজ", "আবার বলো",
  "আরও বলো", "বিস্তারিত", "সংক্ষেপে", "তালিকা",
  // Hindi
  "नमस्ते", "हेलो", "हाय", "मेरा नाम", "मेरा काम", "अगला काम", "फिर से बताओ",
  "और बताओ", "विस्तार", "संक्षेप", "सूची",
];

const OFF_TOPIC_MARKERS = [
  "cricket", "football", "soccer", "movie", "film", "song", "music", "actor",
  "actress", "bollywood", "hollywood", "politics", "election", "minister",
  "stock market", "crypto", "bitcoin", "python code", "javascript", "java code",
  "write code", "homework", "math problem", "recipe", "biryani", "cake",
  "joke", "love story", "girlfriend", "boyfriend", "game", "pubg", "free fire",
];

const CORE_AQUA_OVERRIDE = [
  "fish", "aqua", "aquaculture", "aquafarm", "pond", "water", "oxygen",
  "ph", "ammonia", "weather", "rain", "kbtech", "kanan", "biotech",
  "মাছ", "পুকুর", "জল", "আবহাওয়া", "मछली", "तालाब", "पानी", "मौसम",
];

function isAscii(str) {
  return /^[\x00-\x7F]*$/.test(str);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasMarker(text, markers) {
  const lowered = String(text || "").normalize("NFKC").toLowerCase();
  for (const marker of markers) {
    if (isAscii(marker) && !marker.includes(" ")) {
      if (new RegExp(`(?<!\\w)${escapeRegex(marker)}(?!\\w)`).test(lowered)) {
        return true;
      }
    } else if (lowered.includes(marker)) {
      return true;
    }
  }
  return false;
}

export function normalizeQuestionKey(question) {
  const text = String(question || "").normalize("NFKC").toLowerCase().trim();
  // Preserve Unicode letters, combining marks (essential for Bengali/Hindi matras), digits, and spaces.
  const cleaned = text.replace(/[^\p{L}\p{M}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
  const hashInput = cleaned || text;
  return crypto.createHash("sha256").update(hashInput, "utf8").digest("hex").slice(0, 24);
}

export function isAquascienceQuestion(question) {
  const text = String(question || "").trim();
  if (!text) return false;

  if (hasMarker(text, OFF_TOPIC_MARKERS) && !hasMarker(text, CORE_AQUA_OVERRIDE)) {
    return false;
  }
  if (hasMarker(text, AQUA_KEYWORDS)) {
    return true;
  }
  return text.split(/\s+/).length <= 3;
}

export function classifyQuestion(question) {
  if (!isAquascienceQuestion(question)) return "off_topic";
  if (hasMarker(question, DAILY_DYNAMIC_MARKERS)) return "daily_dynamic";
  if (hasMarker(question, SESSION_DYNAMIC_MARKERS)) return "session_dynamic";
  return "static";
}
