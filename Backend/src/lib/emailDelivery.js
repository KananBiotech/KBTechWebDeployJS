export async function sendAppScriptEmail(payload) {
  const endpoint = (process.env.APP_SCRIPT_URL || "").trim();
  const secret = (process.env.APP_SCRIPT_SECRET || "").trim();
  if (!endpoint || !secret) {
    throw new Error("APP_SCRIPT_URL and APP_SCRIPT_SECRET must be configured on the backend.");
  }

  let body = { ...payload, secret };
  if (payload?.action === "contact") {
    const adminEmail = (process.env.ADMIN_EMAIL || "").trim();
    if (!adminEmail) {
      throw new Error("ADMIN_EMAIL must be configured to receive contact form submissions.");
    }
    body = { ...body, admin_email: adminEmail };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Apps Script returned HTTP ${response.status}`);
    }
    const result = await response.json();
    if (!result || typeof result !== "object" || result.success !== true) {
      throw new Error("Apps Script rejected the email request.");
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}
