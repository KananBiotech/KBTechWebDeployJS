export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite";

const FAILOVER_STATUS_CODES = new Set([401, 403, 429, 503]);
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
  return String(process.env.GEMINI_GENERATION_MODEL || DEFAULT_GENERATION_MODEL).trim();
}

export function configuredGeminiKeyEntries() {
  const entries = [];
  const seen = new Set();

  for (let idx = 1; idx <= 4; idx += 1) {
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

function shouldFailover(statusCode, errorText) {
  if (FAILOVER_STATUS_CODES.has(statusCode)) return true;
  const lowered = String(errorText || "").toLowerCase();
  if (statusCode === 400 && FAILOVER_MARKERS.some((m) => lowered.includes(m))) return true;
  return FAILOVER_MARKERS.some((m) => lowered.includes(m));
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
  const endpoint = String(process.env.APP_SCRIPT_URL || "").trim();
  const secret = String(process.env.APP_SCRIPT_SECRET || "").trim();
  const adminEmail = String(process.env.ADMIN_EMAIL || "").trim();

  if (!endpoint || !secret || !adminEmail) {
    console.warn(
      "[Voice Alert] Skipped admin alert email: APP_SCRIPT_URL, APP_SCRIPT_SECRET, or ADMIN_EMAIL is missing.",
    );
    return false;
  }

  const parsedCooldown = Number.parseInt(process.env.ADMIN_ALERT_COOLDOWN_SECONDS || "3600", 10);
  const cooldownMs = (Number.isFinite(parsedCooldown) ? parsedCooldown : 3600) * 1000;

  const dedupeKey = `${alertType}:${apiEndpoint}:${activeKey}`;
  const now = Date.now();
  const last = lastAlertSent.get(dedupeKey);
  if (last !== undefined && now - last < cooldownMs) return false;
  lastAlertSent.set(dedupeKey, now);

  const resolvedServerUrl = (
    serverUrl ||
    process.env.VOICE_SERVER_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    `http://127.0.0.1:${process.env.PORT || "8002"}`
  ).trim();

  const payload = {
    action: "api_key_alert",
    secret,
    admin_email: adminEmail,
    severity,
    alert_type: alertType,
    service_name: "KBTech AI-VoiceAssistantDoctor Server (Kanan Biotech Private Limited)",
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

export async function generateVoiceReply({
  systemPrompt,
  contents,
  temperature = 0.4,
  maxOutputTokens = 240,
  serverUrl = "",
  apiKeys = null,
}) {
  const entries = apiKeys ?? configuredGeminiKeyEntries();
  if (!entries.length) {
    return { reply: "", error: "No Gemini API key is configured in AI-VoiceAssistantDoctor/.env." };
  }

  const model = getGenerationModel();
  const endpointPath = `models/${model}:generateContent`;
  const url = `${GEMINI_API_BASE}/${endpointPath}`;
  const failedKeys = [];
  let lastError = "Gemini voice request failed.";
  const totalKeys = entries.length;
  let warnedLastKey = false;

  const body = {
    contents,
    systemInstruction: { parts: [{ text: String(systemPrompt || "").trim() }] },
    generationConfig: {
      temperature,
      maxOutputTokens,
    },
  };

  for (let i = 0; i < entries.length; i += 1) {
    const { label, key } = entries[i];
    const isLast = i === entries.length - 1;

    if (totalKeys > 1 && isLast && failedKeys.length > 0 && !warnedLastKey) {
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
    const timer = setTimeout(() => controller.abort(), 25000);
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
      lastError = sanitizeError(`Network error: ${err.message}`, entries);
      failedKeys.push(label);
      if (!isLast) continue;
      break;
    }
    clearTimeout(timer);

    if (response.status === 200) {
      const data = await response.json();
      const candidates = data?.candidates || [];
      if (!candidates.length) {
        return { reply: "", error: "No response returned by Gemini." };
      }
      const parts = candidates[0]?.content?.parts || [];
      const text = parts
        .filter((p) => p && typeof p === "object" && !p.thought && p.text)
        .map((p) => String(p.text))
        .join("\n")
        .trim();
      return text ? { reply: text, error: "" } : { reply: "", error: "Empty response returned by Gemini." };
    }

    const errorText = await extractHttpError(response, entries);
    lastError = errorText;
    if (shouldFailover(response.status, errorText)) {
      failedKeys.push(label);
      console.warn(`[Voice Failover] ${label} failed (${response.status}); moving to next key.`);
      if (!isLast) continue;
      break;
    }
    return { reply: "", error: errorText };
  }

  await sendAdminApiKeyAlert({
    alertType: "all_keys_expired",
    severity: "CRITICAL",
    failedKeys: failedKeys.length ? [...failedKeys] : entries.map((e) => e.label),
    activeKey: "NONE (All keys exhausted/expired)",
    totalKeys,
    apiEndpoint: endpointPath,
    errorSummary: lastError,
    serverUrl,
  });
  return { reply: "", error: lastError };
}
