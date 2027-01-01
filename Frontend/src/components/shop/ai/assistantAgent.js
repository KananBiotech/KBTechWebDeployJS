import { fetchCommunityListings, formatINR } from "../../../services/community.js";

const ASSISTANT_HISTORY_KEY = "kbtech-assistant-chats";

const PRODUCT_KEYWORDS = [
  "rohu",
  "rui",
  "catla",
  "katla",
  "mrigal",
  "mirgel",
  "tilapia",
  "pangasius",
  "pangas",
  "prawn",
  "prawns",
  "shrimp",
  "chingri",
  "dry fish",
  "shutki",
  "fingerling",
  "fingerlings",
  "fish seed",
  "seed",
  "feed",
  "pellet",
  "equipment",
  "aerator",
  "catfish",
  "magur",
  "singhi",
  "koi",
  "bata",
  "pabda",
  "tengra",
  "vetki",
  "bhetki",
  "hilsa",
  "ilish",
  "rupchanda",
  "carp",
  "silver carp",
  "grass carp",
  "common carp",
  "রুই",
  "কাতলা",
  "মৃগেল",
  "চিংড়ি",
  "তিলাপিয়া",
  "পাঙ্গাশ",
  "পোনা",
  "খাবার",
  "শুঁটকি",
  "রোহু",
  "कतला",
  "मछली",
  "झींगा",
  "चारा",
];

const BUY_INTENT_WORDS = [
  "need",
  "want",
  "buy",
  "sell",
  "selling",
  "sold",
  "order",
  "purchase",
  "near",
  "nearby",
  "near me",
  "close",
  "price",
  "rate",
  "cost",
  "cheap",
  "cheapest",
  "lowest",
  "available",
  "stock",
  "seller",
  "shop",
  "store",
  "market",
  "marketplace",
  "listing",
  "listings",
  "product",
  "products",
  "browse",
  "where to get",
  "where can i",
  "find",
  "show me",
  "looking for",
  "deliver",
  "delivery",
  "কিনতে",
  "বিক্রি",
  "দরকার",
  "লাগবে",
  "কাছে",
  "দাম",
  "পাওয়া যায়",
  "অর্ডার",
  "बेच",
  "बिक",
  "खरीदना",
  "चाहिए",
  "पास",
  "दाम",
  "कीमत",
  "ऑर्डर",
];

const COMPANY_WORDS = [
  "kbtech",
  "kanan",
  "biotech",
  "company",
  "director",
  "directors",
  "founder",
  "founded",
  "arindam",
  "suchandra",
  "arpan",
  "kaushik",
  "lokenath",
  "sayan",
  "team",
  "email",
  "contact",
  "phone",
  "office",
  "about",
  "faq",
  "faqs",
  "website",
  "web site",
  "purpose",
  "why this",
  "what is this",
  "this app",
  "this website",
  "this platform",
  "feature",
  "features",
  "login",
  "sign in",
  "register",
  "sign up",
  "otp",
  "password",
  "workspace",
  "partnership",
  "collaboration",
  "service",
  "services",
  "farm management",
  "season tracker",
  "download",
  "install",
  "mission",
  "history",
  "established",
];

const FISH_HEALTH_WORDS = [
  "disease",
  "sick",
  "symptom",
  "treatment",
  "medicine",
  "dose",
  "dosage",
  "mortality",
  "die",
  "dying",
  "dead",
  "floating",
  "gill",
  "gills",
  "fin rot",
  "ulcer",
  "eus",
  "ich",
  "white spot",
  "fungus",
  "fungal",
  "parasite",
  "ammonia",
  "ph",
  "oxygen",
  "hardness",
  "lime",
  "liming",
  "probiotic",
  "zeolite",
  "kmno4",
  "sanitizer",
  "water quality",
  "pond health",
  "green water",
  "algae",
  "smell",
  "fcr",
  "রোগ",
  "ওষুধ",
  "অ্যামোনিয়া",
  "অক্সিজেন",
  "মারা",
  "बीमारी",
  "दवा",
  "अमोनिया",
  "ऑक्सीजन",
];

const STOP_WORDS = new Set([
  "i", "me", "my", "need", "to", "a", "an", "the", "some", "please", "want",
  "buy", "get", "find", "show", "looking", "for", "near", "nearby", "by",
  "around", "in", "at", "from", "with", "of", "fish", "price", "rate", "cost",
  "lowest", "cheap", "cheapest", "best", "fresh", "available", "stock", "can",
  "you", "give", "link", "product", "page", "order", "purchase", "where", "is",
  "are", "any", "have", "do", "does", "today", "now", "here", "local", "farm",
]);

function normalizeText(text) {
  return String(text || "").toLowerCase().replace(/[^\p{L}\p{N}\s+]/gu, " ").replace(/\s+/g, " ").trim();
}

export function extractProductQuery(rawText) {
  const lower = normalizeText(rawText);
  // Check exact known species/categories first
  const aliasMap = [
    ["রুই", "Rohu"],
    ["রোহু", "Rohu"],
    ["rui", "Rohu"],
    ["rohu", "Rohu"],
    ["কাতলা", "Catla"],
    ["कतला", "Catla"],
    ["katla", "Catla"],
    ["catla", "Catla"],
    ["মৃগেল", "Mrigal"],
    ["mrigal", "Mrigal"],
    ["তিলাপিয়া", "Tilapia"],
    ["tilapia", "Tilapia"],
    ["পাঙ্গাশ", "Pangasius"],
    ["pangasius", "Pangasius"],
    ["pangas", "Pangasius"],
    ["চিংড়ি", "Prawn"],
    ["झींगा", "Prawn"],
    ["chingri", "Prawn"],
    ["prawn", "Prawn"],
    ["prawns", "Prawn"],
    ["shrimp", "Shrimp"],
    ["শুঁটকি", "Dry Fish"],
    ["dry fish", "Dry Fish"],
    ["shutki", "Dry Fish"],
    ["পোনা", "Fingerlings"],
    ["fingerling", "Fingerlings"],
    ["fingerlings", "Fingerlings"],
    ["fish seed", "Seed"],
    ["খাবার", "Feed"],
    ["चारा", "Feed"],
    ["feed", "Feed"],
    ["pellet", "Feed"],
    ["magur", "Magur"],
    ["singhi", "Singhi"],
    ["catfish", "Catfish"],
    ["bhetki", "Bhetki"],
    ["vetki", "Bhetki"],
    ["hilsa", "Hilsa"],
    ["ilish", "Hilsa"],
    ["pabda", "Pabda"],
    ["tengra", "Tengra"],
    ["bata", "Bata"],
    ["koi", "Koi"],
    ["equipment", "Equipment"],
    ["aerator", "Aerator"],
  ];
  for (const [needle, canonical] of aliasMap) {
    if (lower.includes(needle)) return canonical;
  }

  const tokens = lower.split(" ").filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  // Ignore generic question words like "sell", "selling", "app", "website", "available"
  const NOISE = new Set(["sell", "selling", "sold", "app", "website", "this", "what", "which", "your", "store", "shop", "market", "marketplace", "product", "products", "listing", "listings"]);
  const cleaned = tokens.filter((t) => !NOISE.has(t));
  return cleaned[0] || "";
}

export function classifyAssistantIntent(text) {
  const lower = normalizeText(text);
  const hasProduct = PRODUCT_KEYWORDS.some((kw) => lower.includes(kw));
  const hasBuy = BUY_INTENT_WORDS.some((kw) => lower.includes(kw));
  const hasHealth = FISH_HEALTH_WORDS.some((kw) => lower.includes(kw));
  const hasCompany = COMPANY_WORDS.some((kw) => lower.includes(kw));
  const asksAboutFishSales =
    /(sell|buy|order|price|available|stock|store|shop|market).*(fish|product|item|মাছ|मछली)|(fish|product|item|মাছ|मछली).*(sell|buy|order|price|available|stock|store|shop|market)/.test(
      lower,
    );

  // Explicit health questions go to Fish Doctor (unless user explicitly says buy/sell/near me)
  if (hasHealth && !hasBuy) {
    return "doctor";
  }
  // Explicit product/nearby buy or "any fish sell in this app?" queries hit the Live Product Finder
  if (
    asksAboutFishSales ||
    (hasProduct && hasBuy) ||
    (hasBuy && (lower.includes("fish") || lower.includes("মাছ") || lower.includes("मछली") || lower.includes("near")))
  ) {
    return "product";
  }
  // Bare fish species query like "rohu fish" or "prawn"
  if (hasProduct && !hasHealth && !hasCompany && lower.split(" ").length <= 5) {
    return "product";
  }
  if (hasCompany) {
    return "company";
  }
  return "general";
}

export async function searchNearbyProducts({
  query,
  buyerLoc,
  fallbackListings = [],
  language = "en",
}) {
  const searchTerm = extractProductQuery(query);
  const lower = normalizeText(query);
  const wantsCheapest =
    lower.includes("cheap") ||
    lower.includes("lowest") ||
    lower.includes("low price") ||
    lower.includes("কম দাম") ||
    lower.includes("সস্তা") ||
    lower.includes("सस्ता");
  const sort = wantsCheapest ? "price_low" : "recommended";

  let found = [];
  let fromServer = false;
  try {
    const data = await fetchCommunityListings({
      sort,
      ...(searchTerm ? { q: searchTerm } : {}),
      ...(buyerLoc?.lat != null ? { lat: buyerLoc.lat, lon: buyerLoc.lon } : {}),
      ...(buyerLoc?.area ? { area: buyerLoc.area } : {}),
      ...(buyerLoc?.city ? { city: buyerLoc.city } : {}),
      ...(buyerLoc?.district ? { district: buyerLoc.district } : {}),
      ...(buyerLoc?.state ? { state: buyerLoc.state } : {}),
    });
    if (Array.isArray(data?.listings)) {
      found = data.listings;
      fromServer = true;
    }
  } catch {
    fromServer = false;
  }

  // Fallback to already loaded listings if offline or server unreachable
  if (!found.length && fallbackListings.length) {
    const term = searchTerm.toLowerCase();
    found = term
      ? fallbackListings.filter((item) => {
          const hay = `${item.fish_name || ""} ${item.category || ""} ${item.description || ""}`.toLowerCase();
          return hay.includes(term);
        })
      : [...fallbackListings];
    if (wantsCheapest) {
      found.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
  }

  const top = found.slice(0, 5);
  const locText = buyerLoc?.label ? ` near **${buyerLoc.label}**` : " on KBTech Market";
  const label = searchTerm || "fresh fish";

  let reply = "";
  if (top.length > 0) {
    if (language === "bn") {
      reply = `${buyerLoc?.label ? `**${buyerLoc.label}**-এর কাছাকাছি ` : ""}**${label}**-এর জন্য **${top.length}টি** পণ্য পাওয়া গেছে। যেকোনো পণ্যের **View Product & Buy** বাটনে ক্লিক করে বিস্তারিত দেখুন, অর্ডার করুন বা সরাসরি ফার্মের সাথে যোগাযোগ করুন:`;
    } else if (language === "hi") {
      reply = `${buyerLoc?.label ? `**${buyerLoc.label}** के पास ` : ""}**${label}** के लिए **${top.length}** विकल्प मिले। किसी भी **View Product & Buy** बटन पर टैप करके उत्पाद पेज खोलें, ऑर्डर करें या सीधे फ़ार्म से संपर्क करें:`;
    } else {
      const first = top[0];
      const asksCatalog = !searchTerm && /\b(sell|selling|available|what fish|any fish)\b/.test(lower);
      reply = asksCatalog
        ? `**Yes!** KBTech (**Kanan Biotech Private Limited**) includes the **KBTech Fresh Fish Store** marketplace where verified farms sell fresh fish, fingerlings, feed, and pond equipment directly to buyers.\n\nHere are **${top.length}** live listing${top.length === 1 ? "" : "s"}${locText} starting from **${formatINR(first.price)}/${first.unit || "kg"}**. Tap **View Product & Buy** on any item below to open the product page, order, or contact the farm:`
        : `I found **${top.length}** ${label} listing${top.length === 1 ? "" : "s"}${locText}${
            wantsCheapest ? " sorted by lowest price" : ""
          }. Starting from **${formatINR(first.price)}/${first.unit || "kg"}**${
            first.proximity_label ? ` (${first.proximity_label})` : ""
          }.\n\nTap **View Product & Buy** on any option below to open the full product page, order, or contact the farm:`;
    }
  } else if (language === "bn") {
    reply = `এই মুহূর্তে **${label}**-এর কোনো তালিকা পাওয়া যায়নি। অনুগ্রহ করে আপনার ডেলিভারি লোকেশন পরিবর্তন করুন অথবা অন্য মাছের নাম (যেমন রুই, কাতলা, চিংড়ি) লিখে খুঁজুন।`;
  } else if (language === "hi") {
    reply = `अभी **${label}** की कोई लिस्टिंग नहीं मिली। कृपया अपना लोकेशन बदलें या दूसरा नाम (जैसे रोहू, कतला, झींगा) खोजें।`;
  } else {
    reply = fromServer
      ? `I couldn't find active **${label}** listings${locText} right now. Try updating your delivery area from the top bar or ask for another species like Rohu, Catla, Tilapia, Prawn, or Feed.`
      : `I couldn't reach the live marketplace right now to check **${label}** listings. Please check your internet connection and try again.`;
  }

  return { reply, products: top, searchTerm };
}

let cachedKnowledge = null;

async function loadCompanyKnowledge() {
  if (cachedKnowledge) return cachedKnowledge;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch("/company-knowledge.json", { signal: ctrl.signal });
    if (!res.ok) return null;
    cachedKnowledge = await res.json();
    return cachedKnowledge;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function answerFromCompanyKnowledge(question, language = "en") {
  const knowledge = await loadCompanyKnowledge();
  const qNorm = normalizeText(question);
  const tokens = qNorm.split(" ").filter((t) => t.length >= 2);

  if (knowledge?.pages?.length) {
    // Handle quick direct facts cleanly — ALWAYS accurate to the full current app & website!
    if (/purpose|why this|what is this|what does|about this (app|website|platform)|feature|what can (i|you) do/.test(qNorm)) {
      return `**KBTech (${knowledge.company_full_name})** is an all-in-one aquascience, fresh fish marketplace, and farm-management platform built for **farmers, buyers, and fish doctors**:\n• **Fresh Fish Store Marketplace (/app & /community):** Buy & sell fresh fish (Rohu, Catla, Tilapia, Prawn, Dry Fish), fingerlings, feed, medicine & pond equipment directly from verified nearby farms with cart, checkout, order tracking, and Call/WhatsApp/SMS contact.\n• **Farm Management Season Hub:** Track **Water Application** (Liming CaO/CaCO₃/CaMg(CO₃)₂, Salt + KMnO₄, Probiotic, Minerals, Sanitizer, Zeolite + Gas, Fertilization), **Water Parameter** (pH, Ammonia, Hardness), **Sampling Details** (ABW, Weight gain, SR, Biomass, Remarks), and **Financial Account (Inputs vs Sales)** with graphs, ROI, profit & loss analysis.\n• **Your KBTech Assistant & AI Fish Doctor:** Live voice & photo help in **EN / বাংলা / हिन्दी**, nearby fish finder with buy links, and full company info.\n• **Installable App (/download):** Works on Android, iOS & Windows with live background notifications.`;
    }
    if (/director|founder|owner|who started|who founded|established|when/.test(qNorm)) {
      return `**${knowledge.company_full_name}** (KBTech) was founded in **${knowledge.founded_year}** by **Arindam Mondal** and is led by directors **${knowledge.directors.join(" and ")}**. Contact email: **${knowledge.email}**.`;
    }
    if (/email|contact|reach|phone|support/.test(qNorm)) {
      return `You can reach **KBTech (${knowledge.company_full_name})** at **${knowledge.email}** or call **+91 95478 99170**. You can also use the **Contact us** page (/contact) for fish-health guidance, partnerships (call back within 24 hours), or feedback.`;
    }
    if (/team|arpan|kaushik|lokenath|sayan|developer/.test(qNorm)) {
      return `KBTech's website, server management, and AI/ML tools are built by **Arpan Patra, Kaushik Das, Lokenath Banarjee, and Sayan** under the leadership of directors **Arindam Mondal** and **Suchandra Mondal**.`;
    }
    if (/farm management|season|water parameter|sampling|profit|loss|hardness|liming/.test(qNorm)) {
      return `KBTech's **Farm Management Season Hub** is available inside the app under **Explore Our Services**.\n• **Water Application**: Liming (CaO, CaCO₃, CaMg(CO₃)₂), Salt + KMnO₄, Probiotic, Minerals, Sanitizer, Zeolite + Gas, Fertilization\n• **Water Parameter**: pH, Ammonia, Hardness (+ DO, Temp)\n• **Sampling Details**: ABW (gm), Weight gain (g), Estimated SR, Est. Biomass (kg), Remarks\n• **Financial Account**: Inputs vs Sales with graphs, ROI, profit & loss analysis, and CSV export.`;
    }

    let bestPage = null;
    let bestScore = 0;
    for (const page of knowledge.pages) {
      const hay = `${page.title} ${page.content}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestPage = page;
      }
    }
    if (bestPage && bestScore > 0) {
      const snippet = bestPage.content.split(/(?<=[.!?])\s+/).slice(0, 4).join(" ");
      return snippet;
    }
  }

  if (language === "bn") {
    return "আমি **আপনার KBTech Assistant**। আপনি আমাকে কাছাকাছি মাছ (যেমন: *আমার কাছে রুই মাছ দরকার*), মাছের রোগ/পুকুরের যত্ন, অথবা KBTech কোম্পানি ও ওয়েবসাইট সম্পর্কে যেকোনো প্রশ্ন করতে পারেন।";
  }
  if (language === "hi") {
    return "मैं **आपका KBTech Assistant** हूँ। आप मुझसे आस-पास की मछली (जैसे: *मुझे पास में रोहू मछली चाहिए*), मछली स्वास्थ्य/तालाब देखभाल, या KBTech कंपनी व वेबसाइट के बारे में कुछ भी पूछ सकते हैं।";
  }
  return "I'm **Your KBTech Assistant** (Kanan Biotech Private Limited). You can ask me:\n• **Find nearby fish**: *\"I need rohu fish nearby\"* or *\"lowest price prawn\"*\n• **Fish Doctor advice**: water quality, pH, ammonia, hardness, diseases, or upload a fish photo\n• **KBTech info**: company directors, services, Farm Management, or contact details (**info@kananbiotech.com**).";
}

const GREETING_ONLY_RE =
  /^(hi|hii+|hello+|hey+|hola|namaste|nomoshkar|namskar|good\s*(morning|afternoon|evening|night)|gm|ge|ok|okay|thanks|thank\s*you|thx|yes|no|hmm+|হ্যালো|নমস্কার|হাই|नमस्ते|हेलो|हाय)[\s!.,?]*$/i;

function summarizeSingleTopic(userText, assistantMsg) {
  const raw = String(userText || "").trim();
  const lower = normalizeText(raw);

  // Product / Marketplace match
  if (assistantMsg?.source === "market" || (assistantMsg?.products?.length > 0)) {
    const firstProd = assistantMsg.products?.[0]?.fish_name;
    const isLowest = /\b(cheap|lowest|low price|কম দাম|সস্তা|सस्ता)\b/.test(lower);
    const isCatalog = /\b(sell|selling|any fish|what fish|which fish)\b/.test(lower);
    if (isCatalog && !extractProductQuery(raw)) return "KBTech Fish Marketplace";
    if (firstProd) {
      return isLowest ? `Lowest Price ${firstProd}` : `Nearby ${firstProd} Listing`;
    }
    return "Fresh Fish Search";
  }

  // Company & Website
  if (/director|founder|who make|who started|who founded|established|owner/.test(lower)) {
    return "KBTech Directors & Founders";
  }
  if (/purpose|why this|what is this|about this (app|website|platform)|feature/.test(lower)) {
    return "About KBTech Platform";
  }
  if (/\b(team|arpan|kaushik|lokenath|sayan|developer)\b/.test(lower)) {
    return "KBTech Team Info";
  }
  if (/\b(email|contact|phone|reach|call|support)\b/.test(lower)) {
    return "KBTech Contact Info";
  }
  if (/farm management|season|inputs vs sales|profit|loss|abw|biomass/.test(lower)) {
    return "Farm Season Management";
  }
  if (/\b(login|register|sign up|sign in|otp|password)\b/.test(lower)) {
    return "KBTech Account Help";
  }
  if (/\b(download|install|android|ios|exe)\b/.test(lower)) {
    return "Install KBTech App";
  }

  // Fish Doctor / Water Quality
  if (/ammonia|nh3|অ্যামোনিয়া|अमोनिया/.test(lower)) return "Pond Ammonia Control";
  if (/oxygen|\bdo\b|অক্সিজেন|ऑक्सीजन/.test(lower)) return "Dissolved Oxygen Guide";
  if (/hardness|alkalinity/.test(lower)) return "Pond Hardness Guide";
  if (/\bph\b/.test(lower)) return "Pond pH Balance";
  if (/liming|lime|cao|caco3|dolomite/.test(lower)) return "Pond Liming Guide";
  if (/probiotic|zeolite|sanitizer|kmno4|fertiliz/.test(lower)) return "Water Treatment Advice";
  if (/fcr|feed|feeding|ration/.test(lower)) return "Fish Feeding & FCR";
  if (/disease|sick|symptom|mortality|die|dying|fungus|ich|ulcer|eus|রোগ|बीमारी/.test(lower)) {
    return "Fish Health Diagnosis";
  }

  return "";
}

export function generateChatTitle(messages = []) {
  // Scan ALL turns (not just message #1!) so greetings like "Hello" don't stick as the chat title
  const turns = [];
  for (let i = 0; i < messages.length; i += 1) {
    const m = messages[i];
    if (m.role !== "user") continue;
    const next = messages[i + 1]?.role === "assistant" ? messages[i + 1] : null;
    turns.push({ user: m, assistant: next });
  }

  if (!turns.length) return "New Chat";

  // 1. Photo analysis check across all turns
  const photoTurn = turns.find((t) => t.user?.image);

  // 2. Skip pure greetings ("hi", "hello", "namaste", etc.) to find real topics
  const meaningfulTurns = turns.filter((t) => {
    const txt = String(t.user?.content || "").trim();
    return txt && !GREETING_ONLY_RE.test(txt);
  });

  // 3. Collect unique topic labels across the whole conversation
  const topicLabels = [];
  for (const turn of meaningfulTurns) {
    const label = summarizeSingleTopic(turn.user?.content, turn.assistant);
    if (label && !topicLabels.includes(label)) {
      topicLabels.push(label);
    }
  }

  if (topicLabels.length === 1) return topicLabels[0];
  if (topicLabels.length >= 2) {
    // Combine concisely when the chat spans two clear topics
    const combined = `${topicLabels[0].replace(/\s+(Info|Listing|Guide|Advice)$/, "")} & ${topicLabels[1].replace(/^KBTech\s+/, "").replace(/\s+(Info|Listing|Guide|Advice)$/, "")}`;
    return combined.length <= 36 ? combined : topicLabels[0];
  }

  if (photoTurn) {
    const raw = String(photoTurn.user?.content || "").trim();
    const lower = normalizeText(raw);
    return !raw || lower === "analyze this fish pond photo"
      ? "Fish Health Photo Check"
      : "Fish Photo Analysis";
  }

  // 4. Clean the first meaningful non-greeting user prompt on a word boundary
  const bestPrompt = meaningfulTurns[0]?.user?.content || "";
  if (bestPrompt) {
    const cleaned = String(bestPrompt)
      .replace(/[?.!,;:]+$/g, "")
      .replace(
        /^(please|hi|hello|hey|can you|could you|tell me|what is|what are|who is|who are|how to|how do i|i want to know|i need to|i need|give me)\s+/i,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();

    if (cleaned && !GREETING_ONLY_RE.test(cleaned)) {
      const titled = /^[a-z]/.test(cleaned)
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;
      if (titled.length <= 32) return titled;
      const cut = titled.slice(0, 32);
      const lastSpace = cut.lastIndexOf(" ");
      return `${lastSpace > 14 ? cut.slice(0, lastSpace) : cut}…`;
    }
  }

  // Pure greeting conversation so far
  return "KBTech Intro Chat";
}

export function readAssistantSessions(userId) {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${ASSISTANT_HISTORY_KEY}-${userId || "guest"}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((sess) => ({
      ...sess,
      title:
        Array.isArray(sess?.messages) && sess.messages.length
          ? generateChatTitle(sess.messages)
          : sess.title || "New Conversation",
    }));
  } catch {
    return [];
  }
}

export function saveAssistantSessions(userId, sessions) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${ASSISTANT_HISTORY_KEY}-${userId || "guest"}`,
      JSON.stringify(sessions.slice(0, 25)),
    );
  } catch {
    // ignore storage errors
  }
}
