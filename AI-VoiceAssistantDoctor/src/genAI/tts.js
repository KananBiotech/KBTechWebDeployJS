import { Communicate } from "edge-tts-universal";
import { configuredGeminiKeyEntries, GEMINI_API_BASE } from "./geminiVoice.js";

const DEFAULT_MALE_VOICES = {
  en: "en-IN-PrabhatNeural",
  bn: "bn-IN-BashkarNeural",
  hi: "hi-IN-MadhurNeural",
};

const DEFAULT_GEMINI_TTS_MODEL = "gemini-2.5-flash-preview-tts";
const DEFAULT_GEMINI_TTS_VOICE = "Charon";

const LANGUAGE_NAMES = {
  en: "Indian English",
  bn: "Bengali",
  hi: "Hindi",
};

const MAX_CACHE_ITEMS = 48;
const audioCache = new Map();

export function getMaleVoice(language) {
  const lang = String(language || "en").trim().toLowerCase();
  if (lang === "bn") return String(process.env.TTS_VOICE_BN || DEFAULT_MALE_VOICES.bn).trim();
  if (lang === "hi") return String(process.env.TTS_VOICE_HI || DEFAULT_MALE_VOICES.hi).trim();
  return String(process.env.TTS_VOICE_EN || DEFAULT_MALE_VOICES.en).trim();
}

export function cleanTextForSpeech(text) {
  return String(text || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/[*_`#]+/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1600);
}

function pcm16ToWav(pcmBytes, sampleRate = 24000, channels = 1) {
  const dataSize = pcmBytes.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28); // byte rate
  header.writeUInt16LE(channels * 2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBytes]);
}

async function tryEdgeFast(spokenText, language) {
  const voice = getMaleVoice(language);
  const rate = String(process.env.TTS_VOICE_RATE || "+0%").trim();
  const pitch = String(process.env.TTS_VOICE_PITCH || "-2Hz").trim();

  let timer;
  try {
    const audioBuffer = await Promise.race([
      (async () => {
        const communicate = new Communicate(spokenText, { voice, rate, pitch });
        const chunks = [];
        for await (const chunk of communicate.stream()) {
          if (chunk?.type === "audio" && chunk.data) {
            chunks.push(Buffer.isBuffer(chunk.data) ? chunk.data : Buffer.from(chunk.data));
          }
        }
        return Buffer.concat(chunks);
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Edge TTS timeout")), 2200);
      }),
    ]);

    if (audioBuffer && audioBuffer.length > 0) {
      return { buffer: audioBuffer, contentType: "audio/mpeg", voiceName: voice };
    }
  } catch (err) {
    console.warn(`[TTS Edge fast] ${voice} skipped (${err.message}); using Gemini Charon.`);
  } finally {
    clearTimeout(timer);
  }
  return null;
}

async function synthesizeWithGemini(spokenText, language) {
  const entries = configuredGeminiKeyEntries();
  if (!entries.length) return null;

  const model = String(process.env.GEMINI_TTS_MODEL || DEFAULT_GEMINI_TTS_MODEL).trim();
  const voice = String(process.env.GEMINI_TTS_VOICE || DEFAULT_GEMINI_TTS_VOICE).trim();
  const langLabel = LANGUAGE_NAMES[language] || "English";
  const url = `${GEMINI_API_BASE}/models/${model}:generateContent`;

  const body = {
    contents: [
      {
        parts: [
          {
            text: `Speak naturally in ${langLabel} with a calm male doctor voice:\n${spokenText}`,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
      },
    },
  };

  for (const { label, key } of entries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let resp;
    try {
      resp = await fetch(url, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      console.warn(`[TTS Gemini] ${label} network error: ${err.message}`);
      continue;
    }
    clearTimeout(timer);

    if (resp.status !== 200) {
      console.warn(`[TTS Gemini] ${label} HTTP ${resp.status}`);
      continue;
    }

    try {
      const data = await resp.json();
      const part = data?.candidates?.[0]?.content?.parts?.[0];
      const inline = part?.inlineData || {};
      const b64Audio = inline.data;
      const mime = String(inline.mimeType || "").toLowerCase();
      if (!b64Audio) continue;
      const rawAudio = Buffer.from(b64Audio, "base64");
      if (mime.includes("pcm") || mime.includes("l16")) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) : 24000;
        return {
          buffer: pcm16ToWav(rawAudio, sampleRate),
          contentType: "audio/wav",
          voiceName: `gemini-${voice}`,
        };
      }
      return {
        buffer: rawAudio,
        contentType: mime || "audio/mpeg",
        voiceName: `gemini-${voice}`,
      };
    } catch (err) {
      console.warn(`[TTS Gemini] parse error: ${err.message}`);
    }
  }
  return null;
}

export async function synthesizeMaleSpeech(text, language = "en") {
  const spoken = cleanTextForSpeech(text);
  if (!spoken) {
    throw new Error("Text is required for voice synthesis.");
  }

  const cacheKey = `${language}::${spoken}`;
  if (audioCache.has(cacheKey)) {
    const hit = audioCache.get(cacheKey);
    audioCache.delete(cacheKey);
    audioCache.set(cacheKey, hit);
    return hit;
  }

  // 1. Fast neural MP3 via edge-tts-universal
  let result = await tryEdgeFast(spoken, language);

  // 2. Reliable studio fallback via Gemini Charon
  if (!result) {
    result = await synthesizeWithGemini(spoken, language);
  }

  if (!result) {
    throw new Error("All voice synthesizers failed temporarily.");
  }

  audioCache.set(cacheKey, result);
  while (audioCache.size > MAX_CACHE_ITEMS) {
    const oldestKey = audioCache.keys().next().value;
    audioCache.delete(oldestKey);
  }
  return result;
}
