import test from "node:test";
import assert from "node:assert/strict";
import { classifyQuestion, normalizeQuestionKey } from "../src/voice/questionClassifier.js";
import { cleanTextForSpeech } from "../src/voice/tts.js";
import {
  groupLegacyQaDocsIntoSessions,
  pickRandomAnswer,
  sanitizeSessionId,
} from "../src/voice/memoryStore.js";
import { parseVisionJsonResponse } from "../src/voice/assistant.js";
import {
  buildFishDiseaseFolderName,
  DEFAULT_DRIVE_PARENT_FOLDER_ID,
  isDiseaseRelatedQuery,
  normalizeDiseaseFolderName,
  normalizeFishName,
} from "../src/voice/driveUpload.js";
import {
  configuredGeminiKeyEntries,
  getGenerationModels,
  isTransientModelError,
  parseImageDataUrl,
} from "../src/voice/geminiVoice.js";

test("classifyQuestion separates daily_dynamic, session_dynamic, static, and off_topic", () => {
  assert.equal(classifyQuestion("What is the weather at my pond today?"), "daily_dynamic");
  assert.equal(classifyQuestion("আজকের আবহাওয়া কেমন?"), "daily_dynamic");
  assert.equal(classifyQuestion("Hello, what are my pending tasks?"), "session_dynamic");
  assert.equal(classifyQuestion("What is the ideal dissolved oxygen for rohu carp?"), "static");
  assert.equal(classifyQuestion("Write javascript code to sort an array"), "off_topic");
  assert.equal(classifyQuestion("Who won the cricket match yesterday?"), "off_topic");
});

test("normalizeQuestionKey preserves Bengali/Hindi matras and strips punctuation", () => {
  const k1 = normalizeQuestionKey("পুকুরের জলের পিএইচ কত?");
  const k2 = normalizeQuestionKey("  পুকুরের   জলের পিএইচ কত  ");
  assert.equal(k1, k2);
  assert.equal(k1.length, 24);
});

test("cleanTextForSpeech removes markdown and URLs", () => {
  const out = cleanTextForSpeech("**Check pH** at https://example.com #pond `now`");
  assert.equal(out, "Check pH at pond now");
});

test("pickRandomAnswer returns one of the variations", () => {
  const list = ["A", "B", "C"];
  assert.ok(list.includes(pickRandomAnswer(list)));
  assert.equal(pickRandomAnswer([]), "");
});

test("normalizeDiseaseFolderName maps variations into single canonical Drive folders", () => {
  assert.equal(normalizeDiseaseFolderName("white spot"), "White Spot (Ich)");
  assert.equal(normalizeDiseaseFolderName("Ichthyophthirius (ich)"), "White Spot (Ich)");
  assert.equal(normalizeDiseaseFolderName("Fin rot"), "Fin Rot and Tail Rot");
  assert.equal(normalizeDiseaseFolderName("tail rot"), "Fin Rot and Tail Rot");
  assert.equal(normalizeDiseaseFolderName("EUS"), "Epizootic Ulcerative Syndrome (EUS)");
  assert.equal(normalizeDiseaseFolderName("saprolegnia fungus"), "Fungal Infection");
  assert.equal(normalizeDiseaseFolderName("none"), "Unidentified Fish Disease");
  assert.equal(normalizeDiseaseFolderName("Swim/Bladder:Issue?"), "Swim Bladder Disease");
  assert.equal(normalizeDiseaseFolderName("Custom/Scale:Lesion?"), "Custom Scale Lesion");
  assert.equal(DEFAULT_DRIVE_PARENT_FOLDER_ID, "13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt");
});

test("normalizeFishName and buildFishDiseaseFolderName group by Fish Name - Disease Name", () => {
  assert.equal(normalizeFishName("rui"), "Rohu");
  assert.equal(normalizeFishName("রুই"), "Rohu");
  assert.equal(normalizeFishName("रोहू"), "Rohu");
  assert.equal(normalizeFishName("katla"), "Catla");
  assert.equal(normalizeFishName("pangas"), "Pangasius");
  assert.equal(normalizeFishName(""), "Unknown Fish");

  assert.equal(
    buildFishDiseaseFolderName("rui", "black spot"),
    "Rohu - Black Spot Disease",
  );
  assert.equal(
    buildFishDiseaseFolderName("Rohu", "Black Spot Disease"),
    "Rohu - Black Spot Disease",
  );
  assert.equal(
    buildFishDiseaseFolderName("catla", "black spot"),
    "Catla - Black Spot Disease",
  );
  assert.equal(
    buildFishDiseaseFolderName("rohu", "fin rot"),
    "Rohu - Fin Rot and Tail Rot",
  );
  assert.equal(
    buildFishDiseaseFolderName("", "white spot"),
    "Unknown Fish - White Spot (Ich)",
  );
});

test("isDiseaseRelatedQuery detects disease questions across EN/BN/HI", () => {
  assert.equal(isDiseaseRelatedQuery("Does my rohu have white spot disease?"), true);
  assert.equal(isDiseaseRelatedQuery("Fish dises check"), true);
  assert.equal(isDiseaseRelatedQuery("মাছের গায়ে ক্ষত ও রোগ হয়েছে"), true);
  assert.equal(isDiseaseRelatedQuery("मछली को बीमारी है क्या?"), true);
  assert.equal(isDiseaseRelatedQuery("What is ideal pond depth?"), false);
});

test("parseImageDataUrl validates allowed image data URLs", () => {
  const parsed = parseImageDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg==");
  assert.equal(parsed.mimeType, "image/jpeg");
  assert.equal(parsed.base64, "/9j/4AAQSkZJRg==");
  assert.equal(parseImageDataUrl(""), null);
  assert.throws(() => parseImageDataUrl("data:image/svg+xml;base64,PHN2Zz4="));
});

test("parseVisionJsonResponse parses JSON, fenced JSON, and fallback text", () => {
  const a = parseVisionJsonResponse(
    '{"reply":"Looks like fin rot.","is_fish_image":true,"has_disease":true,"fish_name":"Rohu","disease_name":"Fin Rot"}',
  );
  assert.equal(a.reply, "Looks like fin rot.");
  assert.equal(a.is_fish_image, true);
  assert.equal(a.has_disease, true);
  assert.equal(a.fish_name, "Rohu");
  assert.equal(a.disease_name, "Fin Rot");

  const b = parseVisionJsonResponse(
    '```json\n{"reply":"Healthy rohu.","is_fish_image":true,"has_disease":false,"disease_name":""}\n```',
  );
  assert.equal(b.is_fish_image, true);
  assert.equal(b.has_disease, false);

  const c = parseVisionJsonResponse("Plain fallback advice");
  assert.equal(c.reply, "Plain fallback advice");
  assert.equal(c.has_disease, false);
});

test("getGenerationModels builds deduplicated fallback chain and detects 503 overload", () => {
  const models = getGenerationModels();
  assert.ok(models.length >= 2);
  assert.equal(new Set(models).size, models.length);
  assert.ok(models.includes("gemini-3.1-flash-lite"));

  assert.equal(
    isTransientModelError(503, "HTTP 503 (UNAVAILABLE): This model is currently experiencing high demand."),
    true,
  );
  assert.equal(isTransientModelError(404, "HTTP 404 (NOT_FOUND): model not found"), true);
  assert.equal(isTransientModelError(401, "HTTP 401: Invalid API key"), false);
});

test("sanitizeSessionId validates IDs and groupLegacyQaDocsIntoSessions merges same-day chats", () => {
  assert.equal(sanitizeSessionId("abc12345-6789"), "abc12345-6789");
  assert.equal(sanitizeSessionId("bad id!"), "");
  assert.equal(sanitizeSessionId("short"), "");

  const legacy = [
    {
      _id: "1",
      date: "2026-12-28",
      language: "en",
      question_text: "[Photo] It's Dises .?",
      latest_answer: "Check water quality.",
      has_image: true,
      created_at: new Date("2026-12-28T10:00:00Z"),
      updated_at: new Date("2026-12-28T10:00:00Z"),
    },
    {
      _id: "2",
      date: "2026-12-28",
      language: "en",
      question_text: "What is a safe oxygen level for fish?",
      latest_answer: "Keep DO above 5 mg/L.",
      created_at: new Date("2026-12-28T10:05:00Z"),
      updated_at: new Date("2026-12-28T10:05:00Z"),
    },
  ];
  const grouped = groupLegacyQaDocsIntoSessions(legacy, new Set());
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].id, "legacy-2026-12-28");
  assert.equal(grouped[0].title, "[Photo] It's Dises .?");
  assert.equal(grouped[0].answer, "Keep DO above 5 mg/L.");
  assert.equal(grouped[0].message_count, 4);
  assert.equal(grouped[0].has_image, true);

  assert.equal(groupLegacyQaDocsIntoSessions(legacy, new Set(["2026-12-28"])).length, 0);
});

test("Voice configuredGeminiKeyEntries reads AI_VoiceAssistantDoctor_apiKey1..5", () => {
  const saved = {};
  for (let i = 1; i <= 5; i += 1) {
    const k = `AI_VoiceAssistantDoctor_apiKey${i}`;
    saved[k] = process.env[k];
    process.env[k] = i === 1 ? "voice-key-1" : i === 5 ? "voice-key-5" : "";
  }
  try {
    const entries = configuredGeminiKeyEntries();
    assert.deepEqual(
      entries.map((e) => e.label),
      ["AI_VoiceAssistantDoctor_apiKey1", "AI_VoiceAssistantDoctor_apiKey5"],
    );
    assert.equal(entries[0].key, "voice-key-1");
    assert.equal(entries[1].key, "voice-key-5");
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
