export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
export const DEFAULT_EMBEDDING_DIMENSIONS = 768;
export const DEFAULT_ALERT_COOLDOWN_SECONDS = 3600;
export const RAG_KEY_PREFIX = "RagBackendAI_apiKey";
export const MAX_API_KEYS = 5;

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
  return String(
    process.env["RagBackendAI_GENERATION_MODEL"] ||
      process.env.GEMINI_GENERATION_MODEL ||
      DEFAULT_GENERATION_MODEL,
  ).trim();
}

export function getEmbeddingModel() {
  return String(
    process.env["RagBackendAI_EMBEDDING_MODEL"] ||
      process.env.GEMINI_EMBEDDING_MODEL ||
      DEFAULT_EMBEDDING_MODEL,
  ).trim();
}

export function getEmbeddingDimensions() {
  const raw = String(
    process.env["RagBackendAI_EMBEDDING_DIMENSIONS"] ||
      process.env.GEMINI_EMBEDDING_DIMENSIONS ||
      DEFAULT_EMBEDDING_DIMENSIONS,
  ).trim();
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_EMBEDDING_DIMENSIONS;
}

/**
 * Returns ordered [{ label, key }] entries for up to 5 RagBackendAI Gemini API keys.
 * Checks RagBackendAI_apiKey1..RagBackendAI_apiKey5 first,
 * then falls back to legacy GEMINI_API_KEY_1..5 / GEMINI_API_KEY if none are set.
 */
export function configuredGeminiKeyEntries() {
  const entries = [];
  const seen = new Set();

  for (let idx = 1; idx <= MAX_API_KEYS; idx += 1) {
    const label = `${RAG_KEY_PREFIX}${idx}`;
    const value = String(process.env[label] || "").trim();
    if (value && !seen.has(value)) {
      entries.push({ label, key: value });
      seen.add(value);
    }
  }

  if (entries.length === 0) {
    for (let idx = 1; idx <= MAX_API_KEYS; idx += 1) {
      const label = `GEMINI_API_KEY_${idx}`;
      const value = String(process.env[label] || "").trim();
      if (value && !seen.has(value)) {
        entries.push({ label, key: value });
        seen.add(value);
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

function normalizeEntries(apiKeys) {
  if (!apiKeys) return configuredGeminiKeyEntries();
  const entries = [];
  const seen = new Set();
  apiKeys.forEach((item, idx) => {
    let label;
    let key;
    if (item && typeof item === "object" && "key" in item) {
      label = item.label || `${RAG_KEY_PREFIX}${idx + 1}`;
      key = String(item.key || "").trim();
    } else if (Array.isArray(item) && item.length === 2) {
      label = item[0];
      key = String(item[1] || "").trim();
    } else {
      label = `${RAG_KEY_PREFIX}${idx + 1}`;
      key = String(item || "").trim();
    }
    if (key && !seen.has(key)) {
      entries.push({ label, key });
      seen.add(key);
    }
  });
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
      const status = err.status || "";
      const message = err.message || "";
      const detail = `HTTP ${response.status} (${status}): ${message}`.replace(/:\s*$/, "");
      return sanitizeError(detail, entries);
    }
  } catch {
    // Plain text fallback below
  }
  return sanitizeError(`HTTP ${response.status}: ${raw.slice(0, 300)}`, entries);
}

export function shouldFailover(statusCode, errorText) {
  if (FAILOVER_STATUS_CODES.has(statusCode)) return true;
  const lowered = String(errorText || "").toLowerCase();
  if (statusCode === 400 && FAILOVER_MARKERS.some((m) => lowered.includes(m))) {
    return true;
  }
  return FAILOVER_MARKERS.some((m) => lowered.includes(m));
}

function extractRetrySeconds(errorText) {
  const match = String(errorText || "").match(/retry in\s+([0-9]+(?:\.[0-9]+)?)s/i);
  if (!match) return null;
  const secs = Number.parseFloat(match[1]);
  if (!Number.isFinite(secs)) return null;
  return Math.min(Math.max(secs + 1.0, 2.0), 65.0);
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
    process.env["RagBackendAI_APP_SCRIPT_URL"] || process.env.APP_SCRIPT_URL || "",
  ).trim();
  const secret = String(
    process.env["RagBackendAI_APP_SCRIPT_SECRET"] || process.env.APP_SCRIPT_SECRET || "",
  ).trim();
  const adminEmail = String(
    process.env["RagBackendAI_ADMIN_EMAIL"] || process.env.ADMIN_EMAIL || "",
  ).trim();

  if (!endpoint || !secret || !adminEmail) {
    console.warn(
      "[Gemini Alert] Skipped admin alert email: APP_SCRIPT_URL, APP_SCRIPT_SECRET, or ADMIN_EMAIL is missing.",
    );
    return false;
  }

  const parsedCooldown = Number.parseInt(
    process.env["RagBackendAI_ADMIN_ALERT_COOLDOWN_SECONDS"] ||
      process.env.ADMIN_ALERT_COOLDOWN_SECONDS ||
      String(DEFAULT_ALERT_COOLDOWN_SECONDS),
    10,
  );
  const cooldownMs =
    (Number.isFinite(parsedCooldown) ? parsedCooldown : DEFAULT_ALERT_COOLDOWN_SECONDS) * 1000;

  const dedupeKey = `${alertType}:${apiEndpoint}:${activeKey}`;
  const now = Date.now();
  const last = lastAlertSent.get(dedupeKey);
  if (last !== undefined && now - last < cooldownMs) {
    return false;
  }
  lastAlertSent.set(dedupeKey, now);

  const resolvedServerUrl = (
    serverUrl ||
    process.env.BACKEND_URL ||
    process.env.RAG_SERVER_URL ||
    process.env.SERVER_URL ||
    process.env.VERCEL_URL ||
    process.env.COMPANY_WEBSITE_URL ||
    "https://kbtech-3.onrender.com/"
  ).trim();

  const payload = {
    action: "api_key_alert",
    secret,
    admin_email: adminEmail,
    severity,
    alert_type: alertType,
    service_name: "KBTech Unified Backend - RagBackendAI (Kanan Biotech Private Limited)",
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
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const result = await response.json();
    const ok = Boolean(result && typeof result === "object" && result.success === true);
    if (!ok) {
      console.warn("[Gemini Alert] Apps Script rejected alert:", result);
      lastAlertSent.delete(dedupeKey);
    }
    return ok;
  } catch (err) {
    console.warn("[Gemini Alert] Failed to send admin email alert:", err.message);
    lastAlertSent.delete(dedupeKey);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function executeWithFailover({
  entries,
  endpointPath,
  buildBody,
  timeoutMs = 30000,
  serverUrl = "",
  suppressAlert = false,
}) {
  if (!entries.length) {
    return {
      data: null,
      error: "No RAG Gemini API key is configured. Check RagBackendAI_apiKey1..5 in Backend/.env.",
    };
  }

  const url = `${GEMINI_API_BASE}/${endpointPath.replace(/^\/+/, "")}`;
  const failedKeys = [];
  let lastError = "Gemini API request failed.";
  const totalKeys = entries.length;
  let warnedLastKey = false;

  for (let i = 0; i < entries.length; i += 1) {
    const { label, key } = entries[i];
    const isLast = i === entries.length - 1;

    if (!suppressAlert && totalKeys > 1 && isLast && failedKeys.length > 0 && !warnedLastKey) {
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
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildBody()),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      lastError = sanitizeError(`Network error calling Gemini: ${err.message}`, entries);
      failedKeys.push(label);
      if (!isLast) continue;
      break;
    }
    clearTimeout(timer);

    if (response.status === 200) {
      try {
        const data = await response.json();
        return { data, error: "" };
      } catch {
        return { data: null, error: "Invalid JSON response from Gemini API." };
      }
    }

    const errorText = await extractHttpError(response, entries);
    lastError = errorText;
    if (shouldFailover(response.status, errorText)) {
      failedKeys.push(label);
      console.warn(`[Gemini Failover] ${label} failed (${response.status}); moving to next key.`);
      if (!isLast) continue;
      break;
    }
    return { data: null, error: errorText };
  }

  if (!suppressAlert) {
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
  }
  return { data: null, error: lastError };
}

export async function generateText({
  systemPrompt,
  contents,
  apiKeys = null,
  model = null,
  temperature = 0.2,
  maxOutputTokens = 2000,
  serverUrl = "",
}) {
  const entries = normalizeEntries(apiKeys);
  const modelName = String(model || getGenerationModel()).trim();

  const { data, error } = await executeWithFailover({
    entries,
    endpointPath: `models/${modelName}:generateContent`,
    buildBody: () => {
      const body = {
        contents,
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      };
      if (systemPrompt && systemPrompt.trim()) {
        body.systemInstruction = { parts: [{ text: systemPrompt.trim() }] };
      }
      return body;
    },
    timeoutMs: 45000,
    serverUrl,
  });

  if (error || !data) {
    return { reply: "", error: error || "Empty response from Gemini." };
  }

  const candidates = data.candidates || [];
  if (!candidates.length) {
    const reason = data.promptFeedback?.blockReason || "no candidates returned";
    return { reply: "", error: `Gemini returned no answer (${reason}).` };
  }

  const parts = candidates[0]?.content?.parts || [];
  const reply = parts
    .filter((part) => part && typeof part === "object" && !part.thought && part.text)
    .map((part) => String(part.text))
    .join("\n")
    .trim();

  if (!reply) {
    return { reply: "", error: "Gemini returned an empty text response." };
  }
  return { reply, error: "" };
}

export async function embedTexts(
  texts,
  {
    taskType = "RETRIEVAL_DOCUMENT",
    apiKeys = null,
    model = null,
    outputDimensionality = null,
    batchSize = 50,
    serverUrl = "",
  } = {},
) {
  if (!texts || !texts.length) return [];

  const entries = normalizeEntries(apiKeys);
  const modelName = String(model || getEmbeddingModel()).trim();
  const dim = outputDimensionality || getEmbeddingDimensions();
  const vectors = [];
  const totalBatches = Math.ceil(texts.length / batchSize);

  for (let start = 0, batchNum = 1; start < texts.length; start += batchSize, batchNum += 1) {
    const batch = texts.slice(start, start + batchSize);
    const isBulk = totalBatches > 1;
    const maxRateRetries = isBulk ? 6 : 0;

    let data = null;
    let error = "";

    for (let attempt = 0; attempt <= maxRateRetries; attempt += 1) {
      if (batch.length === 1) {
        ({ data, error } = await executeWithFailover({
          entries,
          endpointPath: `models/${modelName}:embedContent`,
          buildBody: () => ({
            model: `models/${modelName}`,
            taskType,
            outputDimensionality: dim,
            content: { parts: [{ text: batch[0] }] },
          }),
          timeoutMs: 60000,
          serverUrl,
          suppressAlert: isBulk && attempt < maxRateRetries,
        }));
      } else {
        ({ data, error } = await executeWithFailover({
          entries,
          endpointPath: `models/${modelName}:batchEmbedContents`,
          buildBody: () => ({
            requests: batch.map((t) => ({
              model: `models/${modelName}`,
              taskType,
              outputDimensionality: dim,
              content: { parts: [{ text: t }] },
            })),
          }),
          timeoutMs: 60000,
          serverUrl,
          suppressAlert: isBulk && attempt < maxRateRetries,
        }));
      }

      if (!error && data) break;

      const retryWait = isBulk ? extractRetrySeconds(error) : null;
      if (retryWait && attempt < maxRateRetries && error.includes("429")) {
        console.warn(
          `[RAG Embedder] Rate limit on batch ${batchNum}/${totalBatches}; waiting ${Math.round(retryWait)}s (${attempt + 1}/${maxRateRetries})...`,
        );
        await sleep(retryWait * 1000);
        continue;
      }

      throw new Error(`Gemini embedding failed: ${error}`);
    }

    if (batch.length === 1) {
      const values = data?.embedding?.values;
      if (!values) throw new Error("Gemini embedding response did not contain values.");
      vectors.push(values);
    } else {
      const embeddings = data?.embeddings || [];
      if (embeddings.length !== batch.length) {
        throw new Error(
          `Gemini batch embedding count mismatch: expected ${batch.length}, got ${embeddings.length}.`,
        );
      }
      for (const emb of embeddings) {
        if (!emb?.values) throw new Error("Gemini batch embedding item had no values.");
        vectors.push(emb.values);
      }
    }

    if ((isBulk && batchNum % 2 === 0) || batchNum === totalBatches) {
      console.log(`[RAG Embedder] Progress: ${vectors.length}/${texts.length} chunks embedded.`);
    }
  }

  return vectors;
}
