export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
];
export const VOICE_KEY_PREFIX = "AI_VoiceAssistantDoctor_apiKey";
export const MAX_API_KEYS = 5;

const KEY_FAILOVER_STATUS_CODES = new Set([401, 403, 429]);
const MODEL_FALLBACK_STATUS_CODES = new Set([404, 500, 502, 503, 504]);
const MODEL_OVERLOAD_MARKERS = [
  "high demand",
  "overloaded",
  "unavailable",
  "temporarily unavailable",
  "try again later",
  "capacity",
  "not found",
  "is not found",
];
const FAILOVER_MARKERS = [
  "api key",
  "api_key",
  "api_key_invalid",
  "invalid key",
  "expired",
  "revoked",
  "suspended",
  "quota",
  "rate limit",
  "rate_limit",
  "resource_exhausted",
  "permission_denied",
  "unauthenticated",
  "billing",
  "credit",
  "exceeded",
];

const lastAlertSent = new Map();

export function getGenerationModel() {
  return String(
    process.env["AI_VoiceAssistantDoctor_GENERATION_MODEL"] ||
      process.env.GEMINI_GENERATION_MODEL ||
      DEFAULT_GENERATION_MODEL,
  ).trim();
}

export function getGenerationModels() {
  const primary = getGenerationModel();
  const customFallbacks = String(
    process.env["AI_VoiceAssistantDoctor_FALLBACK_MODELS"] ||
      process.env.GEMINI_FALLBACK_MODELS ||
      "",
  )
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const candidates = [primary, ...(customFallbacks.length ? customFallbacks : DEFAULT_FALLBACK_MODELS)];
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

/**
 * Returns ordered [{ label, key }] entries for up to 5 AI-VoiceAssistantDoctor Gemini API keys.
 * Checks AI_VoiceAssistantDoctor_apiKey1..AI_VoiceAssistantDoctor_apiKey5 first,
 * then falls back to legacy GEMINI_API_KEY_1..5 / GEMINI_API_KEY if none are set.
 */
export function configuredGeminiKeyEntries() {
  const entries = [];
  const seen = new Set();

  for (let idx = 1; idx <= MAX_API_KEYS; idx += 1) {
    const label = `${VOICE_KEY_PREFIX}${idx}`;
    const val = String(process.env[label] || "").trim();
    if (val && !seen.has(val)) {
      entries.push({ label, key: val });
      seen.add(val);
    }
  }

  if (entries.length === 0) {
    for (let idx = 1; idx <= MAX_API_KEYS; idx += 1) {
      const label = `GEMINI_API_KEY_${idx}`;
      const val = String(process.env[label] || "").trim();
      if (val && !seen.has(val)) {
        entries.push({ label, key: val });
        seen.add(val);
      }
    }
    const fallback = String(process.env.GEMINI_API_KEY || "").trim();
    if (fallback && !seen.has(fallback)) {
      const label = entries.length === 0 ? "GEMINI_API_KEY" : `GEMINI_API_KEY_${entries.length + 1}`;
      entries.push({ label, key: fallback });
      seen.add(fallback);
    }
  }

  return entries;
}

function sanitizeError(text, entries) {
  let safe = String(text || "").trim();
  for (const { key } of entries) {
    if (key && safe.includes(key)) {
      safe = safe.split(key).join("[REDACTED]");
    }
  }
  return safe.slice(0, 600);
}

async function extractHttpError(response, entries) {
  const raw = await response.text().catch(() => "");
  try {
    const data = JSON.parse(raw);
    const err = data?.error;
    if (err && typeof err === "object") {
      return sanitizeError(
        `HTTP ${response.status} (${err.status || ""}): ${err.message || ""}`,
        entries,
      );
    }
  } catch {
    // Plain text fallback below
  }
  return sanitizeError(`HTTP ${response.status}: ${raw.slice(0, 300)}`, entries);
}

function shouldFailoverKey(statusCode, errorText) {
  if (KEY_FAILOVER_STATUS_CODES.has(statusCode)) return true;
  const lowered = String(errorText || "").toLowerCase();
  if (statusCode === 400 && FAILOVER_MARKERS.some((m) => lowered.includes(m))) return true;
  return FAILOVER_MARKERS.some((m) => lowered.includes(m));
}

export function isTransientModelError(statusCode, errorText) {
  if (MODEL_FALLBACK_STATUS_CODES.has(statusCode)) return true;
  const lowered = String(errorText || "").toLowerCase();
  return MODEL_OVERLOAD_MARKERS.some((m) => lowered.includes(m));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendAdminApiKeyAlert({
  alertType,
  severity,
  failedKeys,
  activeKey,
  totalKeys,
  apiEndpoint,
  errorSummary,
  serverUrl = "",
}) {
  const endpoint = String(
    process.env["AI_VoiceAssistantDoctor_APP_SCRIPT_URL"] || process.env.APP_SCRIPT_URL || "",
  ).trim();
  const secret = String(
    process.env["AI_VoiceAssistantDoctor_APP_SCRIPT_SECRET"] ||
      process.env.APP_SCRIPT_SECRET ||
      "",
  ).trim();
  const adminEmail = String(
    process.env["AI_VoiceAssistantDoctor_ADMIN_EMAIL"] || process.env.ADMIN_EMAIL || "",
  ).trim();

  if (!endpoint || !secret || !adminEmail) {
    console.warn(
      "[Voice Alert] Skipped admin alert email: APP_SCRIPT_URL, APP_SCRIPT_SECRET, or ADMIN_EMAIL is missing.",
    );
    return false;
  }

  const parsedCooldown = Number.parseInt(
    process.env["AI_VoiceAssistantDoctor_ADMIN_ALERT_COOLDOWN_SECONDS"] ||
      process.env.ADMIN_ALERT_COOLDOWN_SECONDS ||
      "3600",
    10,
  );
  const cooldownMs = (Number.isFinite(parsedCooldown) ? parsedCooldown : 3600) * 1000;

  const dedupeKey = `${alertType}:${apiEndpoint}:${activeKey}`;
  const now = Date.now();
  const last = lastAlertSent.get(dedupeKey);
  if (last !== undefined && now - last < cooldownMs) return false;
  lastAlertSent.set(dedupeKey, now);

  const resolvedServerUrl = (
    serverUrl ||
    process.env.BACKEND_URL ||
    process.env.VOICE_SERVER_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    `http://127.0.0.1:${process.env.PORT || "8000"}`
  ).trim();

  const payload = {
    action: "api_key_alert",
    secret,
    admin_email: adminEmail,
    severity,
    alert_type: alertType,
    service_name: "KBTech Unified Backend - AI-VoiceAssistantDoctor (Kanan Biotech Private Limited)",
    server_url: resolvedServerUrl,
    api_endpoint: apiEndpoint,
    failed_keys: failedKeys,
    active_key: activeKey,
    total_keys: totalKeys,
    error_summary: String(errorSummary || "").slice(0, 600),
    timestamp: new Date().toISOString(),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    const ok = Boolean(result && typeof result === "object" && result.success === true);
    if (!ok) {
      console.warn("[Voice Alert] Apps Script rejected alert:", result);
      lastAlertSent.delete(dedupeKey);
    }
    return ok;
  } catch (err) {
    console.warn("[Voice Alert] Failed to send admin alert email:", err.message);
    lastAlertSent.delete(dedupeKey);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const MAX_IMAGE_BASE64_LENGTH = 1_500_000; // ~1.1 MB binary image
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

/**
 * Parses and validates a browser data URL (`data:image/jpeg;base64,...`)
 * into `{ mimeType, base64 }` for Gemini inlineData and Drive upload.
 */
export function parseImageDataUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) {
    throw new Error("Only valid JPG, PNG, or WebP images are supported.");
  }
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    throw new Error("Unsupported image format. Please upload JPG, PNG, or WebP.");
  }
  const base64 = match[2].replace(/\s+/g, "");
  if (!base64) {
    throw new Error("Uploaded image appears to be empty.");
  }
  if (base64.length > MAX_IMAGE_BASE64_LENGTH) {
    throw new Error("Image is too large even after compression. Please upload a smaller photo.");
  }
  return { mimeType, base64 };
}

export async function generateVoiceReply({
  systemPrompt,
  contents,
  temperature = 0.4,
  maxOutputTokens = 240,
  responseMimeType = null,
  mediaResolution = null,
  serverUrl = "",
  apiKeys = null,
  models = null,
}) {
  const entries = apiKeys ?? configuredGeminiKeyEntries();
  if (!entries.length) {
    return {
      reply: "",
      error: "No Voice Gemini API key is configured. Check AI_VoiceAssistantDoctor_apiKey1..5 in Backend/.env.",
    };
  }

  const modelList = Array.isArray(models) && models.length ? models : getGenerationModels();
  const failedKeys = new Set();
  let lastError = "Gemini voice request failed.";
  let lastWasModelOverload = false;
  let retriedFinal = false;
  const totalKeys = entries.length;
  let warnedLastKey = false;

  const generationConfig = {
    temperature,
    maxOutputTokens,
  };
  if (responseMimeType) {
    generationConfig.responseMimeType = responseMimeType;
  }
  if (mediaResolution) {
    generationConfig.mediaResolution = mediaResolution;
  }

  const body = {
    contents,
    systemInstruction: { parts: [{ text: String(systemPrompt || "").trim() }] },
    generationConfig,
  };

  for (let mIdx = 0; mIdx < modelList.length; mIdx += 1) {
    const model = modelList[mIdx];
    const isLastModel = mIdx === modelList.length - 1;
    const endpointPath = `models/${model}:generateContent`;
    const url = `${GEMINI_API_BASE}/${endpointPath}`;
    let moveToNextModel = false;

    for (let i = 0; i < entries.length; i += 1) {
      const { label, key } = entries[i];
      if (failedKeys.has(label)) continue;

      const remainingKeys = entries.filter((e) => !failedKeys.has(e.label));
      const isLastKey = remainingKeys.length === 1;

      if (totalKeys > 1 && isLastKey && failedKeys.size > 0 && !warnedLastKey) {
        warnedLastKey = true;
        await sendAdminApiKeyAlert({
          alertType: "last_key_active",
          severity: "WARNING",
          failedKeys: [...failedKeys],
          activeKey: label,
          totalKeys,
          apiEndpoint: endpointPath,
          errorSummary: lastError,
          serverUrl,
        });
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: {
            "x-goog-api-key": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        lastError = sanitizeError(`Network error on ${model}: ${err.message}`, entries);
        lastWasModelOverload = true;
        if (!isLastModel) {
          console.warn(`[Voice Fallback] ${model} network error; switching to next model.`);
          moveToNextModel = true;
          break;
        }
        if (!isLastKey) continue;
        break;
      }
      clearTimeout(timer);

      if (response.status === 200) {
        const data = await response.json();
        const candidates = data?.candidates || [];
        if (!candidates.length) {
          return { reply: "", error: "No response returned by Gemini.", model };
        }
        const parts = candidates[0]?.content?.parts || [];
        const text = parts
          .filter((p) => p && typeof p === "object" && !p.thought && p.text)
          .map((p) => String(p.text))
          .join("\n")
          .trim();
        const usageMeta = data?.usageMetadata || null;
        const usage = usageMeta
          ? {
              input_tokens: Number(usageMeta.promptTokenCount || 0),
              output_tokens: Number(usageMeta.candidatesTokenCount || 0),
              total_tokens: Number(usageMeta.totalTokenCount || 0),
            }
          : null;
        return text
          ? { reply: text, error: "", usage, model }
          : { reply: "", error: "Empty response returned by Gemini.", usage, model };
      }

      const errorText = await extractHttpError(response, entries);
      lastError = errorText;

      // Transient model overload (503 high demand, 500, 404): switch to next
      // low-cost fallback model WITHOUT marking the API key as expired.
      if (isTransientModelError(response.status, errorText) && !shouldFailoverKey(response.status, errorText)) {
        lastWasModelOverload = true;
        if (!isLastModel) {
          console.warn(`[Voice Model Fallback] ${model} returned HTTP ${response.status}; trying ${modelList[mIdx + 1]}.`);
          moveToNextModel = true;
          break;
        }
        // On the final model, wait briefly once and retry one last time.
        if (response.status === 503 && !retriedFinal) {
          retriedFinal = true;
          await sleep(600);
          i -= 1;
          continue;
        }
        break;
      }

      // Quota/rate-limit on this model: try another key first, or fallback model if only 1 key.
      if (shouldFailoverKey(response.status, errorText)) {
        if (response.status === 429 && totalKeys === 1 && !isLastModel) {
          lastWasModelOverload = true;
          console.warn(`[Voice Model Fallback] ${model} hit 429 rate limit; trying ${modelList[mIdx + 1]}.`);
          moveToNextModel = true;
          break;
        }
        lastWasModelOverload = false;
        failedKeys.add(label);
        console.warn(`[Voice Key Failover] ${label} failed (${response.status}); moving to next key.`);
        if (!isLastKey) continue;
        break;
      }

      return { reply: "", error: errorText, model };
    }

    if (moveToNextModel) continue;
    if (failedKeys.size >= totalKeys) break;
  }

  // Only send "all keys expired" alert when keys actually failed, not on temporary 503 spikes.
  if (!lastWasModelOverload || failedKeys.size >= totalKeys) {
    await sendAdminApiKeyAlert({
      alertType: "all_keys_expired",
      severity: "CRITICAL",
      failedKeys: failedKeys.size ? [...failedKeys] : entries.map((e) => e.label),
      activeKey: "NONE (All keys exhausted/expired)",
      totalKeys,
      apiEndpoint: `models/${modelList[0]}:generateContent`,
      errorSummary: lastError,
      serverUrl,
    });
  }

  if (lastWasModelOverload && failedKeys.size < totalKeys) {
    return {
      reply: "",
      error: "AI service is temporarily busy (high demand). Please wait a few seconds and try again.",
    };
  }
  return { reply: "", error: lastError };
}
