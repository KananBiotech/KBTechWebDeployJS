import crypto from "node:crypto";

export const MAX_SESSION_MESSAGES = 60;

export function todayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function sanitizeSessionId(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  if (/^[a-zA-Z0-9_-]{8,80}$/.test(clean)) return clean;
  return "";
}

export function generateSessionId() {
  return crypto.randomUUID();
}

function buildSessionTitle(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Fish Doctor Consultation";
  return clean.length > 72 ? `${clean.slice(0, 72)}...` : clean;
}

/**
 * Appends one user+assistant exchange to a single ChatGPT-style session document
 * in `voice_chat_sessions` (no base64 images or private Drive URLs stored here).
 */
export async function appendChatSessionTurn(
  db,
  {
    sessionId,
    userId,
    farmerName,
    userText,
    assistantText,
    language = "en",
    dateStr = todayStr(),
    hasImage = false,
  },
) {
  const resolvedId = sanitizeSessionId(sessionId) || generateSessionId();
  if (!db) return resolvedId;

  const now = new Date();
  const nowIso = now.toISOString();
  const userMsg = {
    id: crypto.randomUUID(),
    role: "user",
    content: String(userText || "").trim(),
    language,
    ...(hasImage ? { has_image: true } : {}),
    created_at: nowIso,
  };
  const assistantMsg = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: String(assistantText || "").trim(),
    language,
    created_at: nowIso,
  };

  try {
    const col = db.collection("voice_chat_sessions");
    const existing = await col.findOne({ session_id: resolvedId, user_id: String(userId) });
    if (existing) {
      const nextMessages = [...(Array.isArray(existing.messages) ? existing.messages : []), userMsg, assistantMsg]
        .slice(-MAX_SESSION_MESSAGES);
      const nextHasImage = Boolean(existing.has_image || hasImage);
      await col.updateOne(
        { _id: existing._id },
        {
          $set: {
            messages: nextMessages,
            message_count: Number(existing.message_count || (existing.messages?.length || 0)) + 2,
            last_message: assistantMsg.content.slice(0, 240),
            has_image: nextHasImage,
            language,
            date: dateStr,
            updated_at: now,
          },
        },
      );
    } else {
      await col.insertOne({
        session_id: resolvedId,
        user_id: String(userId),
        farmer_name: String(farmerName || "Farmer").slice(0, 80),
        title: buildSessionTitle(userMsg.content || (hasImage ? "[Photo] Aquafarming photo" : "")),
        last_message: assistantMsg.content.slice(0, 240),
        language,
        date: dateStr,
        has_image: Boolean(hasImage),
        message_count: 2,
        messages: [userMsg, assistantMsg],
        created_at: now,
        updated_at: now,
      });
    }
  } catch (err) {
    console.warn("[Voice Session] Save failed:", err?.message || err);
  }
  return resolvedId;
}

/**
 * Groups legacy per-Q&A `voice_qa_memory` documents (saved before sessions existed)
 * by date so older consultations appear cleanly as 1 session card per day.
 */
export function groupLegacyQaDocsIntoSessions(docs, existingDates = new Set()) {
  const byDate = new Map();
  for (const d of docs || []) {
    const dateKey = String(d?.date || "unknown");
    if (existingDates.has(dateKey)) continue;
    if (!byDate.has(dateKey)) byDate.set(dateKey, []);
    byDate.get(dateKey).push(d);
  }

  const sessions = [];
  for (const [dateKey, items] of byDate.entries()) {
    const sorted = [...items].sort(
      (a, b) => new Date(a.created_at || a.updated_at || 0) - new Date(b.created_at || b.updated_at || 0),
    );
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const hasImage = sorted.some((x) => Boolean(x.has_image));
    const messages = [];
    for (const row of sorted) {
      messages.push({
        id: `${String(row._id)}-u`,
        role: "user",
        content: String(row.question_text || "").trim(),
        language: row.language || "en",
        ...(row.has_image ? { has_image: true } : {}),
        created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      });
      messages.push({
        id: `${String(row._id)}-a`,
        role: "assistant",
        content: String(row.latest_answer || "").trim(),
        language: row.language || "en",
        created_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      });
    }
    const title = buildSessionTitle(first?.question_text || "");
    const lastAnswer = String(last?.latest_answer || "").slice(0, 240);
    sessions.push({
      id: `legacy-${dateKey}`,
      session_id: `legacy-${dateKey}`,
      title,
      question: title,
      answer: lastAnswer,
      language: last?.language || first?.language || "en",
      date: dateKey,
      message_count: messages.length,
      has_image: hasImage,
      is_legacy: true,
      updated_at: last?.updated_at ? new Date(last.updated_at).toISOString() : null,
    });
  }
  return sessions.sort((a, b) => String(b.updated_at || b.date).localeCompare(String(a.updated_at || a.date)));
}

export async function listChatSessions(db, { userId, language = "all", limit = 40 }) {
  if (!db) return [];
  const uid = String(userId);
  const query = { user_id: uid };
  if (language === "en" || language === "bn" || language === "hi") {
    query.language = language;
  }

  const docs = await db
    .collection("voice_chat_sessions")
    .find(query, { projection: { messages: 0 } })
    .sort({ updated_at: -1 })
    .limit(limit)
    .toArray();

  const mapped = docs.map((d) => ({
    id: d.session_id || String(d._id),
    session_id: d.session_id || String(d._id),
    title: d.title || "Fish Doctor Consultation",
    question: d.title || "Fish Doctor Consultation",
    answer: d.last_message || "",
    language: d.language || "en",
    date: d.date || "",
    message_count: Number(d.message_count || 0),
    has_image: Boolean(d.has_image),
    is_legacy: false,
    updated_at: d.updated_at ? new Date(d.updated_at).toISOString() : null,
  }));

  // Also group pre-session legacy rows (only for dates without a real session)
  const existingDates = new Set(mapped.map((m) => m.date).filter(Boolean));
  const legacyDocs = await db
    .collection("voice_qa_memory")
    .find({ user_id: uid, ...(query.language ? { language: query.language } : {}) })
    .sort({ updated_at: -1 })
    .limit(120)
    .toArray();
  const legacySessions = groupLegacyQaDocsIntoSessions(legacyDocs, existingDates);

  return [...mapped, ...legacySessions].slice(0, limit);
}

export async function getChatSession(db, { userId, sessionId }) {
  if (!db) return null;
  const uid = String(userId);
  const sid = String(sessionId || "").trim();
  if (!sid) return null;

  if (sid.startsWith("legacy-")) {
    const dateKey = sid.slice("legacy-".length);
    const docs = await db
      .collection("voice_qa_memory")
      .find({ user_id: uid, date: dateKey })
      .sort({ created_at: 1, updated_at: 1 })
      .limit(60)
      .toArray();
    if (!docs.length) return null;
    const messages = [];
    for (const row of docs) {
      messages.push({
        id: `${String(row._id)}-u`,
        role: "user",
        content: String(row.question_text || "").trim(),
        language: row.language || "en",
        ...(row.has_image ? { has_image: true } : {}),
        created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      });
      messages.push({
        id: `${String(row._id)}-a`,
        role: "assistant",
        content: String(row.latest_answer || "").trim(),
        language: row.language || "en",
        created_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      });
    }
    const first = docs[0];
    const last = docs[docs.length - 1];
    return {
      id: sid,
      session_id: sid,
      title: buildSessionTitle(first.question_text || ""),
      language: last.language || first.language || "en",
      date: dateKey,
      has_image: docs.some((x) => Boolean(x.has_image)),
      message_count: messages.length,
      is_legacy: true,
      messages,
      updated_at: last.updated_at ? new Date(last.updated_at).toISOString() : null,
    };
  }

  const doc = await db.collection("voice_chat_sessions").findOne({
    session_id: sid,
    user_id: uid,
  });
  if (!doc) return null;
  return {
    id: doc.session_id,
    session_id: doc.session_id,
    title: doc.title || "Fish Doctor Consultation",
    language: doc.language || "en",
    date: doc.date || "",
    has_image: Boolean(doc.has_image),
    message_count: Number(doc.message_count || (doc.messages?.length || 0)),
    is_legacy: false,
    messages: Array.isArray(doc.messages) ? doc.messages : [],
    updated_at: doc.updated_at ? new Date(doc.updated_at).toISOString() : null,
  };
}

export async function deleteChatSession(db, { userId, sessionId }) {
  if (!db) return false;
  const uid = String(userId);
  const sid = String(sessionId || "").trim();
  if (!sid) return false;
  if (sid.startsWith("legacy-")) {
    const dateKey = sid.slice("legacy-".length);
    const res = await db.collection("voice_qa_memory").deleteMany({ user_id: uid, date: dateKey });
    return res.deletedCount > 0;
  }
  const res = await db.collection("voice_chat_sessions").deleteOne({
    session_id: sid,
    user_id: uid,
  });
  return res.deletedCount > 0;
}

export async function findTodayEntry(db, { userId, questionKey, language, dateStr }) {
  if (!db) return null;
  try {
    return await db.collection("voice_qa_memory").findOne({
      user_id: String(userId),
      question_key: questionKey,
      language,
      date: dateStr,
    });
  } catch {
    return null;
  }
}

export async function findPreviousDayEntry(db, { userId, questionKey, language, todayDate }) {
  if (!db) return null;
  try {
    return await db.collection("voice_qa_memory").findOne(
      {
        user_id: String(userId),
        question_key: questionKey,
        language,
        date: { $lt: todayDate },
      },
      { sort: { date: -1 } },
    );
  } catch {
    return null;
  }
}

export async function findOtherUserStaticAnswers(db, { userId, questionKey, language, limit = 5 }) {
  if (!db) return [];
  try {
    const docs = await db
      .collection("voice_qa_memory")
      .find(
        {
          user_id: { $ne: String(userId) },
          question_key: questionKey,
          language,
          question_type: "static",
        },
        { projection: { latest_answer: 1, answer_variations: 1 } },
      )
      .sort({ updated_at: -1 })
      .limit(limit)
      .toArray();

    const pool = [];
    for (const doc of docs) {
      for (const ans of doc.answer_variations || []) {
        if (ans && !pool.includes(ans)) pool.push(ans);
      }
      if (doc.latest_answer && !pool.includes(doc.latest_answer)) {
        pool.push(doc.latest_answer);
      }
    }
    return pool;
  } catch {
    return [];
  }
}

export function pickRandomAnswer(variations) {
  const clean = (variations || []).map((v) => String(v || "").trim()).filter(Boolean);
  if (!clean.length) return "";
  return clean[Math.floor(Math.random() * clean.length)];
}

export async function recordQaEntry(
  db,
  {
    userId,
    farmerName,
    questionKey,
    questionText,
    answerText,
    language,
    dateStr,
    questionType,
    variationReason,
    previousDateRef = null,
    extraMeta = null,
  },
) {
  const now = new Date();
  if (!db) return { ask_count: 1, duplicate_prevented: false };

  const existing = await findTodayEntry(db, { userId, questionKey, language, dateStr });
  if (existing && !extraMeta?.has_image) {
    let existingVariations = Array.isArray(existing.answer_variations)
      ? [...existing.answer_variations]
      : [];
    if (answerText && !existingVariations.includes(answerText)) {
      existingVariations.push(answerText);
      if (existingVariations.length > 6) {
        existingVariations = existingVariations.slice(-6);
      }
    }

    const newCount = Number(existing.ask_count || 1) + 1;
    await db.collection("voice_qa_memory").updateOne(
      { _id: existing._id },
      {
        $set: {
          latest_answer: answerText,
          answer_variations: existingVariations,
          question_type: questionType,
          variation_reason: variationReason,
          updated_at: now,
        },
        $inc: { ask_count: 1 },
      },
    );
    return { ask_count: newCount, duplicate_prevented: true };
  }

  const doc = {
    user_id: String(userId),
    farmer_name: farmerName,
    question_key: questionKey,
    question_text: String(questionText || "").trim(),
    language,
    date: dateStr,
    question_type: questionType,
    latest_answer: answerText,
    answer_variations: answerText ? [answerText] : [],
    variation_reason: variationReason,
    ask_count: 1,
    created_at: now,
    updated_at: now,
  };
  if (previousDateRef) {
    doc.previous_date_ref = previousDateRef;
  }
  if (extraMeta && typeof extraMeta === "object") {
    Object.assign(doc, extraMeta);
  }

  await db.collection("voice_qa_memory").insertOne(doc);
  return { ask_count: 1, duplicate_prevented: false };
}

export async function bumpAskCount(db, docId, selectedAnswer) {
  if (!db) return 1;
  try {
    const res = await db.collection("voice_qa_memory").findOneAndUpdate(
      { _id: docId },
      {
        $inc: { ask_count: 1 },
        $set: { latest_answer: selectedAnswer, updated_at: new Date() },
      },
      { returnDocument: "after" },
    );
    return res ? Number(res.ask_count || 1) : 1;
  } catch {
    return 1;
  }
}
