const API_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");
const GUEST_ID_KEY = "kbtech-guest-id";

export function getGuestId() {
  try {
    let existing = localStorage.getItem(GUEST_ID_KEY);
    if (!existing) {
      existing =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(GUEST_ID_KEY, existing);
    }
    return existing;
  } catch {
    return "";
  }
}

// Routes the browser through the main API, which forwards requests to the Gemini RAG backend.
export async function streamChat(messages, { onToken, signal, language = "en" }) {
  const latest = messages[messages.length - 1];
  const storedUser = JSON.parse(
    localStorage.getItem("upolobdhi-user") || sessionStorage.getItem("upolobdhi-user") || "null",
  );
  const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
  const guestId = token ? "" : getGuestId();

  const response = await fetch(`${API_URL}/api/ai/chat/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      message: latest?.content,
      history: messages.slice(0, -1).map(({ role, content }) => ({ role, content })),
      user_id: storedUser?.id,
      language,
      ...(guestId ? { guest_id: guestId } : {}),
    }),
    signal,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "The assistant is unavailable right now. Please try again in a moment.");
  }

  const reply = payload.reply || "I couldn't generate an answer just now.";
  onToken(reply, payload.access, {
    used: payload.guest_questions_used,
    limit: payload.guest_questions_limit,
    remaining: payload.remaining_questions,
  });
  return reply;
}
