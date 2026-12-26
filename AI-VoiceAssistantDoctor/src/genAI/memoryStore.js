export function todayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  },
) {
  const now = new Date();
  if (!db) return { ask_count: 1, duplicate_prevented: false };

  const existing = await findTodayEntry(db, { userId, questionKey, language, dateStr });
  if (existing) {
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
