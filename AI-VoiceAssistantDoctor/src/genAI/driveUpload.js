export const DEFAULT_DRIVE_PARENT_FOLDER_ID = "13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt";

const CANONICAL_FISH_NAMES = [
  { name: "Rohu", patterns: [/\brohu\b/, /\brui\b/, "labeo rohita", "রুই", "रोहू"] },
  { name: "Catla", patterns: [/\bcatla\b/, /\bkatla\b/, "labeo catla", "catla catla", "কাতলা", "कतला"] },
  { name: "Mrigal", patterns: [/\bmrigal\b/, /\bmrigel\b/, "cirrhinus mrigala", "মৃগেল", "मृगल"] },
  { name: "Tilapia", patterns: ["tilapia", "oreochromis", "তেলাপিয়া", "तिलापिया"] },
  { name: "Pangasius", patterns: ["pangasius", /\bpangas\b/, /\bbasa\b/, "পাঙ্গাস", "पंगासियस"] },
  { name: "Magur", patterns: [/\bmagur\b/, "walking catfish", "clarias", "মাগুর", "मांगुर"] },
  { name: "Singi", patterns: [/\bsingi\b/, /\bsinghi\b/, /\bshingi\b/, "heteropneustes", "শিং", "सिंघी"] },
  { name: "Pabda", patterns: [/\bpabda\b/, "ompok", "পাবদা", "पबदा"] },
  { name: "Koi", patterns: [/\bkoi\b/, "anabas", "climbing perch", "কই", "कोइ"] },
  { name: "Common Carp", patterns: ["common carp", "cyprinus carpio", "scale carp", "mirror carp"] },
  { name: "Grass Carp", patterns: ["grass carp", "ctenopharyngodon"] },
  { name: "Silver Carp", patterns: ["silver carp", "hypophthalmichthys"] },
  { name: "Bighead Carp", patterns: ["bighead carp", "big head carp"] },
  { name: "Bata", patterns: [/\bbata\b/, "labeo bata", "বাটা"] },
  { name: "Calbasu", patterns: ["calbasu", "kalbaus", "labeo calbasu", "কালবাউস"] },
  { name: "Hilsa", patterns: ["hilsa", "ilish", "tenualosa", "ইলিশ", "हिलसा"] },
  { name: "Tiger Prawn", patterns: ["tiger prawn", "tiger shrimp", /\bbagda\b/, "penaeus monodon", "বাগদা"] },
  { name: "Vannamei Shrimp", patterns: ["vannamei", "whiteleg shrimp", "white leg shrimp", "litopenaeus"] },
  { name: "Golda Prawn", patterns: ["golda", "freshwater prawn", "macrobrachium", "গলদা"] },
  { name: "Shrimp", patterns: ["shrimp", "prawn", "চিংড়ি", "झींगा"] },
  { name: "Catfish", patterns: ["catfish"] },
  { name: "Goldfish", patterns: ["goldfish", "gold fish"] },
  { name: "Betta", patterns: ["betta", "siamese fighting"] },
  { name: "Guppy", patterns: ["guppy"] },
  { name: "Carp", patterns: [/\bcarp\b/] },
];

const CANONICAL_DISEASE_FOLDERS = [
  {
    folder: "White Spot (Ich)",
    patterns: ["white spot", "ichthyophthirius", /\bich\b/, "white-spot", "sada dag", "सफेद दाग"],
  },
  {
    folder: "Black Spot Disease",
    patterns: ["black spot", "black-spot", "black spots", "neascus", "kalo dag", "काला दाग"],
  },
  {
    folder: "Fin Rot and Tail Rot",
    patterns: ["fin rot", "tail rot", "fin & tail rot", "fin/tail rot", "fin-rot", "tail-rot"],
  },
  {
    folder: "Epizootic Ulcerative Syndrome (EUS)",
    patterns: ["epizootic ulcerative", /\beus\b/, "ulcerative syndrome", "ulcer disease", "deep ulcer"],
  },
  {
    folder: "Red Spot Disease",
    patterns: ["red spot", "hemorrhagic septicemia", "haemorrhagic septicaemia", "red pest", "aeromonas"],
  },
  {
    folder: "Dropsy",
    patterns: ["dropsy", "pinecone", "abdominal swelling", "bloated belly"],
  },
  {
    folder: "Gill Rot",
    patterns: ["gill rot", "branchiomycosis", "gill infection", "gill necrosis", "gill disease"],
  },
  {
    folder: "Fungal Infection",
    patterns: ["fungal", "fungus", "saprolegnia", "cotton wool", "cotton mouth", "cottony"],
  },
  {
    folder: "Argulus (Fish Lice)",
    patterns: ["argulus", "fish lice", "fish louse", "lice"],
  },
  {
    folder: "Anchor Worm",
    patterns: ["anchor worm", "lernaea"],
  },
  {
    folder: "Columnaris",
    patterns: ["columnaris", "saddleback", "flavobacterium"],
  },
  {
    folder: "Velvet Disease",
    patterns: ["velvet", "oodinium", "gold dust"],
  },
  {
    folder: "Pop-Eye (Exophthalmia)",
    patterns: ["pop eye", "popeye", "pop-eye", "exophthalmia"],
  },
  {
    folder: "Swim Bladder Disease",
    patterns: ["swim bladder"],
  },
  {
    folder: "Parasitic Infection",
    patterns: ["parasite", "parasitic", "fluke", "dactylogyrus", "gyrodactylus", "ich-like"],
  },
  {
    folder: "Bacterial Infection",
    patterns: ["bacterial infection", "bacterial disease", "vibrio", "edwardsiella"],
  },
];

const DISEASE_QUERY_MARKERS = [
  // English
  "disease", "diseas", "dises", "infection", "infected", "sick", "ill", "unwell",
  "symptom", "symptoms", "treatment", "medicine", "cure", "remedy", "diagnos",
  "white spot", "ich", "fin rot", "tail rot", "ulcer", "eus", "dropsy", "gill rot",
  "red spot", "fungus", "fungal", "parasite", "lice", "argulus", "lesion", "wound",
  "sore", "bleeding", "swollen", "bloated", "dying", "dead", "mortality", "floating",
  "gasping", "pop eye", "popeye", "columnaris", "velvet", "rotting", "spot", "spots",
  "patch", "patches", "worm", "scale", "blister", "rash",
  // Bengali
  "রোগ", "অসুখ", "সংক্রমণ", "ওষুধ", "চিকিৎসা", "ক্ষত", "ঘা", "দাগ", "ফুলে", "পচা",
  "ছত্রাক", "পরজীবী", "মারা", "মরছে", "মৃত্যু", "ফুলকা", "পাখনা", "রক্ত", "পোকা",
  // Hindi
  "बीमारी", "रोग", "संक्रमण", "दवा", "उपचार", "इलाज", "घाव", "दाग", "धब्बे", "सूजन",
  "सड़न", "फंगस", "परजीवी", "मर", "मृत्यु", "गलफड़", "पंख", "खून", "कीड़ा", "जख्म",
];

export function getDriveParentFolderId() {
  return String(process.env.FISH_DISEASE_DRIVE_FOLDER_ID || DEFAULT_DRIVE_PARENT_FOLDER_ID).trim();
}

export function getDriveParentFolderUrl(folderId = getDriveParentFolderId()) {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}

export function isDiseaseRelatedQuery(text) {
  const lowered = String(text || "").normalize("NFKC").toLowerCase().trim();
  if (!lowered) return false;
  return DISEASE_QUERY_MARKERS.some((marker) => lowered.includes(marker));
}

function toTitleCase(input) {
  return String(input || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/^[A-Z0-9()&-]{2,6}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/**
 * Normalizes any Gemini-returned disease name into one consistent Google Drive
 * folder name so that ONE disease maps cleanly to ONE folder.
 */
export function normalizeDiseaseFolderName(rawDiseaseName) {
  const cleaned = String(rawDiseaseName || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || /^(none|null|n\/a|unknown|healthy|no disease|normal)$/i.test(cleaned)) {
    return "Unidentified Fish Disease";
  }

  const lowered = cleaned.toLowerCase();
  for (const entry of CANONICAL_DISEASE_FOLDERS) {
    const matched = entry.patterns.some((p) =>
      p instanceof RegExp ? p.test(lowered) : lowered.includes(p),
    );
    if (matched) return entry.folder;
  }

  return toTitleCase(cleaned).slice(0, 60) || "Unidentified Fish Disease";
}

/**
 * Normalizes any Gemini-returned fish species name into one consistent English label.
 */
export function normalizeFishName(rawFishName) {
  const cleaned = String(rawFishName || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    !cleaned ||
    /^(none|null|n\/a|unknown|unknown fish|fish|unidentified|not sure|other)$/i.test(cleaned)
  ) {
    return "Unknown Fish";
  }

  const lowered = cleaned.toLowerCase();
  for (const entry of CANONICAL_FISH_NAMES) {
    const matched = entry.patterns.some((p) =>
      p instanceof RegExp ? p.test(lowered) : lowered.includes(p),
    );
    if (matched) return entry.name;
  }

  return toTitleCase(cleaned).slice(0, 35) || "Unknown Fish";
}

/**
 * Builds the Google Drive folder name as: "{Fish Name} - {Disease Name}"
 * so same fish + same disease always goes into one folder, and any other
 * fish or disease gets its own separate folder.
 */
export function buildFishDiseaseFolderName(rawFishName, rawDiseaseName) {
  const fish = normalizeFishName(rawFishName);
  const disease = normalizeDiseaseFolderName(rawDiseaseName);
  return `${fish} - ${disease}`.slice(0, 96).trim();
}

function extensionForMime(mimeType) {
  const lower = String(mimeType || "").toLowerCase();
  if (lower === "image/png") return "png";
  if (lower === "image/webp") return "webp";
  return "jpg";
}

function buildFileName(fishName, diseaseName, farmerName, mimeType) {
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    "_",
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const safeFish = String(fishName || "Fish")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  const safeDisease = String(diseaseName || "FishDisease")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  const safeFarmer = String(farmerName || "Farmer")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20) || "Farmer";
  return `${stamp}_${safeFish || "Fish"}_${safeDisease || "Disease"}_${safeFarmer}.${extensionForMime(mimeType)}`;
}

/**
 * Uploads a fish disease image to Google Drive organized as one folder per
 * "{Fish Name} - {Disease Name}" combination via Google Apps Script Web App.
 */
export async function uploadFishDiseaseImageToDrive({
  imageBase64,
  mimeType = "image/jpeg",
  fishName,
  diseaseName,
  farmerName = "Farmer",
  question = "",
  language = "en",
}) {
  const parentFolderId = getDriveParentFolderId();
  const parentFolderUrl = getDriveParentFolderUrl(parentFolderId);
  const normalizedFish = normalizeFishName(fishName);
  const normalizedDisease = normalizeDiseaseFolderName(diseaseName);
  const folderName = buildFishDiseaseFolderName(normalizedFish, normalizedDisease);
  const scriptUrl = String(process.env.DRIVE_UPLOAD_SCRIPT_URL || "").trim();
  const secret = String(
    process.env.DRIVE_UPLOAD_SECRET || process.env.APP_SCRIPT_SECRET || "",
  ).trim();

  if (!scriptUrl || !secret) {
    return {
      attempted: false,
      uploaded: false,
      status: "pending_script_config",
      fish_name: normalizedFish,
      disease_name: normalizedDisease,
      folder_name: folderName,
      parent_folder_id: parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_url: parentFolderUrl,
      file_url: null,
      file_id: null,
      file_name: null,
      message:
        "Drive upload script not configured yet (set DRIVE_UPLOAD_SCRIPT_URL and DRIVE_UPLOAD_SECRET in AI-VoiceAssistantDoctor/.env).",
    };
  }

  const fileName = buildFileName(normalizedFish, normalizedDisease, farmerName, mimeType);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upload_fish_disease_image",
        secret,
        parent_folder_id: parentFolderId,
        // Send combined "Fish Name - Disease Name" as disease_name too so even
        // an already-deployed Apps Script creates the exact folder without redeploying.
        folder_name: folderName,
        fish_name: normalizedFish,
        raw_disease_name: normalizedDisease,
        disease_name: folderName,
        image_base64: imageBase64,
        mime_type: mimeType,
        file_name: fileName,
        farmer_name: String(farmerName || "Farmer").slice(0, 80),
        question: String(question || "").slice(0, 400),
        language,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Drive Apps Script returned HTTP ${response.status}`);
    }

    const result = await response.json().catch(() => null);
    if (!result || result.success !== true) {
      throw new Error(result?.error || "Drive Apps Script rejected the upload.");
    }

    return {
      attempted: true,
      uploaded: true,
      status: "uploaded",
      fish_name: normalizedFish,
      disease_name: normalizedDisease,
      folder_name: result.folder_name || folderName,
      parent_folder_id: result.parent_folder_id || parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_id: result.folder_id || null,
      folder_url: result.folder_url || parentFolderUrl,
      file_id: result.file_id || null,
      file_url: result.file_url || null,
      file_name: result.file_name || fileName,
      message: `Saved to Google Drive folder "${result.folder_name || folderName}".`,
    };
  } catch (err) {
    console.warn("[Drive Upload] Failed:", err?.message || err);
    return {
      attempted: true,
      uploaded: false,
      status: "failed",
      fish_name: normalizedFish,
      disease_name: normalizedDisease,
      folder_name: folderName,
      parent_folder_id: parentFolderId,
      parent_folder_url: parentFolderUrl,
      folder_url: parentFolderUrl,
      file_url: null,
      file_id: null,
      file_name: null,
      message: `Drive upload failed: ${String(err?.message || err).slice(0, 180)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function logFishDiseaseUploadMetadata(db, payload) {
  if (!db) return;
  try {
    await db.collection("fish_disease_uploads").insertOne({
      user_id: String(payload.userId || ""),
      farmer_name: String(payload.farmerName || "Farmer"),
      question: String(payload.question || "").slice(0, 500),
      language: payload.language || "en",
      fish_name: payload.driveUpload?.fish_name || "Unknown Fish",
      disease_name: payload.driveUpload?.disease_name || "Unidentified Fish Disease",
      folder_name: payload.driveUpload?.folder_name || "Unknown Fish - Unidentified Fish Disease",
      parent_folder_id: payload.driveUpload?.parent_folder_id || getDriveParentFolderId(),
      parent_folder_url: payload.driveUpload?.parent_folder_url || getDriveParentFolderUrl(),
      drive_status: payload.driveUpload?.status || "pending_script_config",
      drive_file_id: payload.driveUpload?.file_id || null,
      drive_file_url: payload.driveUpload?.file_url || null,
      drive_folder_url: payload.driveUpload?.folder_url || null,
      error_message: payload.driveUpload?.uploaded ? null : payload.driveUpload?.message || null,
      created_at: new Date(),
    });
  } catch (err) {
    console.warn("[Drive Upload Log] MongoDB insert failed:", err?.message || err);
  }
}
