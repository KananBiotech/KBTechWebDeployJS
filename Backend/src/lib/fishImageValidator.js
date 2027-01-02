import {
  DEFAULT_DRIVE_PARENT_FOLDER_ID,
  getDriveParentFolderUrl,
} from "../voice/driveUpload.js";
import {
  configuredGeminiKeyEntries,
  GEMINI_API_BASE,
  parseImageDataUrl,
} from "../voice/geminiVoice.js";

export const SELL_FISH_KEY_PREFIX = "SELL_FISH_GEMINI_API_KEY_";
export const SELL_FISH_MAX_KEYS = 4;
export const DEFAULT_SELL_FISH_MODEL = "gemini-2.5-flash";
export const DEFAULT_SELL_FISH_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
];

// Canonical names matching the quick-pick chips in SellFishForm.jsx
export const KNOWN_SELL_FISH_LIST = [
  { name: "Rohu", category: "Fresh Fish", patterns: [/\brohu\b/, /\brui\b/, "labeo rohita", "রুই", "रोहू"] },
  { name: "Catla", category: "Fresh Fish", patterns: [/\bcatla\b/, /\bkatla\b/, "labeo catla", "catla catla", "কাতলা", "कतला"] },
  { name: "Mrigal", category: "Fresh Fish", patterns: [/\bmrigal\b/, /\bmrigel\b/, "cirrhinus mrigala", "মৃগেল", "मृगल"] },
  { name: "Tilapia", category: "Fresh Fish", patterns: ["tilapia", "oreochromis", "তেলাপিয়া", "तिलापिया"] },
  { name: "Pangasius", category: "Fresh Fish", patterns: ["pangasius", /\bpangas\b/, /\bbasa\b/, "পাঙ্গাস", "पंगासियस"] },
  { name: "Pabda", category: "Fresh Fish", patterns: [/\bpabda\b/, "ompok", "পাবদা", "पबदा"] },
  { name: "Magur", category: "Fresh Fish", patterns: [/\bmagur\b/, "walking catfish", "clarias", "মাগুর", "मांगुर"] },
  { name: "Koi", category: "Fresh Fish", patterns: [/\bkoi\b/, "anabas", "climbing perch", "কই", "कोइ"] },
  { name: "Singi", category: "Fresh Fish", patterns: [/\bsingi\b/, /\bsinghi\b/, /\bshingi\b/, "heteropneustes", "শিং", "सिंघी"] },
  { name: "Tiger Prawn", category: "Shrimp & Prawn", patterns: ["tiger prawn", "tiger shrimp", /\bbagda\b/, "penaeus monodon", "বাগদা"] },
  { name: "Vannamei Shrimp", category: "Shrimp & Prawn", patterns: ["vannamei", "whiteleg shrimp", "litopenaeus"] },
  { name: "Golda Prawn", category: "Shrimp & Prawn", patterns: ["golda", "macrobrachium", "freshwater prawn", "গলদা"] },
  { name: "Hilsa", category: "Fresh Fish", patterns: ["hilsa", "ilish", "tenualosa", "ইলিশ", "हिलसा"] },
  { name: "Common Carp", category: "Fresh Fish", patterns: ["common carp", "cyprinus carpio"] },
  { name: "Grass Carp", category: "Fresh Fish", patterns: ["grass carp", "ctenopharyngodon"] },
  { name: "Silver Carp", category: "Fresh Fish", patterns: ["silver carp", "hypophthalmichthys"] },
  { name: "Bata", category: "Fresh Fish", patterns: [/\bbata\b/, "labeo bata", "বাটা"] },
];

const MODEL_FALLBACK_STATUS_CODES = new Set([404, 500, 502, 503, 504]);

const SYSTEM_PROMPT = `You are a strict aquaculture photo verification AI for KBTech Fresh Fish Marketplace.
Inspect the captured camera photo and respond ONLY with a single valid JSON object.

Rules:
1. Set "is_real_fish" to true ONLY if this is a genuine, real-life photograph showing a real fish, prawn, shrimp, or fish fingerling (raw/live/freshly harvested).
2. Set "is_real_fish" to false for ANY of the following:
   - Cartoon, drawing, painting, sticker, logo, toy, or AI-generated image
   - Photo of another phone, laptop, tablet, monitor, or printed photo (screen capture / moiré / bezels)
   - Cooked food dish, curry, fried meal, or restaurant plate (unless clearly raw whole fish ready for sale)
   - Human face, selfie, hand without a fish, animal, plant, random object, or empty pond/water
   - Extremely dark, blank, or completely blurry/unrecognizable photo
3. If "is_real_fish" is true, try to identify the species name in "fish_name". Prefer exact matches from this list when clearly identifiable:
   Rohu, Catla, Mrigal, Tilapia, Pangasius, Pabda, Magur, Koi, Singi, Tiger Prawn.
   If it is another real species (e.g. Hilsa, Common Carp, Grass Carp, Silver Carp, Bata, Golda Prawn, Vannamei Shrimp), return that common name. If you cannot tell the exact species, return "".
4. Set "category" to "Shrimp & Prawn" for prawns/shrimp, "Dry Fish" for dried fish, "Fish Seed & Fingerlings" for tiny fry/fingerlings, or "Fresh Fish" otherwise.
5. Set "confidence" to an integer 0-100 reflecting how sure you are.
6. Set "reason" to a short, clear 1-sentence message for the farmer.

JSON schema:
{"is_real_fish": boolean, "confidence": integer, "fish_name": string, "category": string, "reason": string}`;

/**
 * Returns ordered [{ label, key }] for the 4 dedicated Sell Fish Gemini API keys:
 * SELL_FISH_GEMINI_API_KEY_1..4, falling back to existing AI_VoiceAssistantDoctor / GEMINI keys
 * if none of the dedicated keys are configured yet.
 */
export function configuredSellFishGeminiKeys() {
  const entries = [];
  const seen = new Set();

  for (let idx = 1; idx <= SELL_FISH_MAX_KEYS; idx += 1) {
    const label = `${SELL_FISH_KEY_PREFIX}${idx}`;
    const val = String(process.env[label] || "").trim();
    if (val && !seen.has(val)) {
      entries.push({ label, key: val });
      seen.add(val);
    }
  }

  if (entries.length > 0) return entries;
  return configuredGeminiKeyEntries();
}

export function getSellFishModels() {
  const primary = String(
    process.env.SELL_FISH_GEMINI_MODEL || DEFAULT_SELL_FISH_MODEL,
  ).trim();
  const customFallbacks = String(process.env.SELL_FISH_GEMINI_FALLBACK_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const candidates = [
    primary,
    ...(customFallbacks.length ? customFallbacks : DEFAULT_SELL_FISH_FALLBACK_MODELS),
  ];
  const seen = new Set();
  const ordered = [];
  for (const model of candidates) {
    if (model && !seen.has(model)) {
      seen.add(model);
      ordered.push(model);
    }
  }
  return ordered;
}

export function canonicalizeFishName(rawName) {
  const text = String(rawName || "").trim();
  if (!text) return { name: "", category: "" };
  const lower = text.toLowerCase();

  for (const entry of KNOWN_SELL_FISH_LIST) {
    for (const pat of entry.patterns) {
      if (pat instanceof RegExp ? pat.test(lower) : lower.includes(pat)) {
        return { name: entry.name, category: entry.category };
      }
    }
  }

  // Keep clean capitalized species name if Gemini identified another real species
  const cleaned = text
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (cleaned.toLowerCase() === "unknown" || cleaned.toLowerCase() === "none") {
    return { name: "", category: "" };
  }
  return { name: cleaned, category: "" };
}

function safeParseModelJson(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function sanitizeError(text, entries) {
  let safe = String(text || "").trim();
  for (const { key } of entries) {
    if (key && safe.includes(key)) {
      safe = safe.split(key).join("[REDACTED]");
    }
  }
  return safe.slice(0, 300);
}

/**
 * Analyzes a captured fish photo using Gemini with 4-key automatic failover.
 */
export async function analyzeSellFishImage({
  imageDataUrl,
  apiKeys = null,
  models = null,
  timeoutMs = 20000,
}) {
  const parsedImage = parseImageDataUrl(imageDataUrl);
  if (!parsedImage) {
    throw new Error("A captured fish photo is required.");
  }

  const entries = apiKeys ?? configuredSellFishGeminiKeys();
  if (!entries.length) {
    throw new Error(
      "No Gemini API key configured. Add SELL_FISH_GEMINI_API_KEY_1..4 in Backend/.env.",
    );
  }

  const modelList = Array.isArray(models) && models.length ? models : getSellFishModels();
  let lastError = "Could not verify image with Gemini AI.";

  for (const { label, key } of entries) {
    for (const model of modelList) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: "Analyze this live camera capture. Is it a real fish photo? If yes, identify the species name.",
                  },
                  {
                    inlineData: {
                      mimeType: parsedImage.mimeType,
                      data: parsedImage.base64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 250,
              responseMimeType: "application/json",
            },
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => "");
          lastError = `${label} (${model}) HTTP ${response.status}: ${sanitizeError(errBody, entries)}`;
          // If this model is unavailable/overloaded, try the next model on the same key first
          if (MODEL_FALLBACK_STATUS_CODES.has(response.status)) {
            continue;
          }
          // For key/quota/auth errors (401/403/429/etc.), immediately fail over to the next API key
          console.warn(`[SellFish Gemini] Key failover from ${label}:`, lastError);
          break;
        }

        const data = await response.json();
        const candidateText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || "")
            .join("")
            .trim() || "";

        const parsed = safeParseModelJson(candidateText);
        if (!parsed || typeof parsed.is_real_fish !== "boolean") {
          lastError = `${label} (${model}) returned invalid JSON response.`;
          continue;
        }

        const canonical = canonicalizeFishName(parsed.fish_name || "");
        const allowedCategories = new Set([
          "Fresh Fish",
          "Shrimp & Prawn",
          "Dry Fish",
          "Fish Seed & Fingerlings",
        ]);
        const category = parsed.is_real_fish
          ? canonical.category ||
            (allowedCategories.has(parsed.category) ? parsed.category : "Fresh Fish")
          : "";

        return {
          is_real_fish: parsed.is_real_fish,
          confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
          fish_name: parsed.is_real_fish ? canonical.name : "",
          category,
          reason: String(parsed.reason || "").trim().slice(0, 260) || (
            parsed.is_real_fish
              ? "Verified real fish photo."
              : "This does not look like a real fish photo. Please capture a clear real-time photo of your fish."
          ),
          model_used: model,
          key_used: label,
        };
      } catch (err) {
        lastError = `${label} (${model}) failed: ${sanitizeError(err?.message || err, entries)}`;
        console.warn(`[SellFish Gemini] Failover after error on ${label}:`, lastError);
        // Move to next API key on network/timeout errors
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error(lastError);
}

/**
 * Stores a captured photo in Google Drive:
 *  - Real fish:  <Parent Folder> / Sell Fish / <Fish Name> / <file>
 *  - Not fish:   <Parent Folder> / NotFish / <file>
 */
export async function uploadSellFishPhotoToDrive({
  imageDataUrl,
  fishName,
  sellerName = "Farmer",
  rootFolderName = "Sell Fish",
  flatFolder = false,
  reason = "",
  timeoutMs = 25000,
}) {
  const scriptUrl = String(
    process.env.SELL_FISH_DRIVE_SCRIPT_URL || process.env.DRIVE_UPLOAD_SCRIPT_URL || "",
  ).trim();
  const secret = String(
    process.env.SELL_FISH_DRIVE_SECRET || process.env.DRIVE_UPLOAD_SECRET || "",
  ).trim();
  const parentFolderId = String(
    process.env.SELL_FISH_DRIVE_FOLDER_ID ||
      process.env.FISH_DISEASE_DRIVE_FOLDER_ID ||
      DEFAULT_DRIVE_PARENT_FOLDER_ID,
  ).trim();
  const parentFolderUrl = getDriveParentFolderUrl(parentFolderId);

  const safeRoot = String(rootFolderName || "Sell Fish").trim() || "Sell Fish";
  const safeFishFolder = flatFolder
    ? safeRoot
    : String(fishName || "").trim() || "Unidentified Fish";
  const folderPath = flatFolder ? safeRoot : `${safeRoot}/${safeFishFolder}`;

  if (!scriptUrl || !secret) {
    return {
      attempted: false,
      uploaded: false,
      status: "pending_script_config",
      fish_name: safeFishFolder,
      folder_name: safeFishFolder,
      folder_path: folderPath,
      parent_folder_id: parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_url: parentFolderUrl,
      file_id: null,
      file_url: null,
      message: `Configure SELL_FISH_DRIVE_SCRIPT_URL & secret to auto-save inside "${folderPath}".`,
    };
  }

  const parsedImage = parseImageDataUrl(imageDataUrl);
  if (!parsedImage) {
    return {
      attempted: false,
      uploaded: false,
      status: "no_image",
      fish_name: safeFishFolder,
      folder_name: safeFishFolder,
      folder_path: folderPath,
      file_url: null,
      message: "No image to upload.",
    };
  }

  const ext = parsedImage.mimeType === "image/png" ? "png" : parsedImage.mimeType === "image/webp" ? "webp" : "jpg";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filePrefix = flatFolder ? "not_fish" : "sell_fish";
  const filePart = safeFishFolder.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40) || "fish";
  const fileName = `${filePrefix}_${stamp}_${filePart}.${ext}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload_sell_fish_image",
        secret,
        parent_folder_id: parentFolderId,
        root_folder_name: safeRoot,
        flat_folder: Boolean(flatFolder),
        fish_name: safeFishFolder,
        folder_name: safeFishFolder,
        reason: String(reason || "").slice(0, 260),
        seller_name: String(sellerName || "Farmer").slice(0, 80),
        mime_type: parsedImage.mimeType,
        file_name: fileName,
        image_base64: parsedImage.base64,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const result = await response.json().catch(() => null);
    if (!result || result.success !== true) {
      throw new Error(result?.error || "Drive Apps Script rejected the upload.");
    }

    return {
      attempted: true,
      uploaded: true,
      status: "uploaded",
      fish_name: safeFishFolder,
      folder_name: result.folder_name || safeFishFolder,
      folder_path: result.folder_path || folderPath,
      parent_folder_id: result.parent_folder_id || parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_id: result.folder_id || null,
      folder_url: result.folder_url || parentFolderUrl,
      file_id: result.file_id || null,
      file_url: result.file_url || null,
      file_name: result.file_name || fileName,
      message: `Saved to Google Drive: ${result.folder_path || folderPath}`,
    };
  } catch (err) {
    console.warn("[SellFish Drive Upload] Failed:", err?.message || err);
    return {
      attempted: true,
      uploaded: false,
      status: "failed",
      fish_name: safeFishFolder,
      folder_name: safeFishFolder,
      folder_path: folderPath,
      parent_folder_id: parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_url: parentFolderUrl,
      file_id: null,
      file_url: null,
      message: `Drive upload failed: ${String(err?.message || err).slice(0, 160)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
