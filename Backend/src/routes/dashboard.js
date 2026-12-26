import { Router } from "express";
import { ObjectId } from "mongodb";
import { authenticatedUser, formatDateYYYYMMDD, toIsoOrNull } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { fetchLiveWeather, reverseGeocodeCoords } from "../lib/weather.js";

const router = Router();

export function serializeActivity(doc) {
  return {
    id: String(doc._id),
    title: doc.title || "",
    category: doc.category || "General",
    scheduled_time: doc.scheduled_time || "",
    priority: doc.priority || "normal",
    notes: doc.notes || "",
    date: doc.date || "",
    completed: Boolean(doc.completed),
    created_at: toIsoOrNull(doc.created_at),
  };
}

router.get("/reverse-geocode", async (req, res) => {
  const lat = Number.parseFloat(req.query?.lat);
  const lon = Number.parseFloat(req.query?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: "Valid lat and lon coordinates are required." });
  }
  const result = await reverseGeocodeCoords(lat, lon);
  return res.json(result);
});

router.get("/weather", async (req, res) => {
  let city = String(req.query?.city || "").trim() || null;
  const latRaw = req.query?.lat;
  const lonRaw = req.query?.lon;
  const lat = latRaw !== undefined && latRaw !== null && latRaw !== "" ? Number.parseFloat(latRaw) : null;
  const lon = lonRaw !== undefined && lonRaw !== null && lonRaw !== "" ? Number.parseFloat(lonRaw) : null;

  if (!city && (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon))) {
    city = "Kolkata,IN";
  }

  try {
    const data = await fetchLiveWeather({
      city,
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
    });
    return res.json(data);
  } catch (err) {
    if (err?.code === "NOT_FOUND") {
      return res.status(404).json({ error: err.message });
    }
    return res.status(502).json({
      error: `Unable to fetch live weather right now: ${err?.message || err}`,
    });
  }
});

router.get("/activities", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    const db = await getDatabase();
    const dateFilter = String(req.query?.date || "").trim();
    const query = { user_id: user.id };
    if (dateFilter) query.date = dateFilter;

    const docs = await db
      .collection("farmer_activities")
      .find(query)
      .sort({ completed: 1, created_at: -1 })
      .limit(100)
      .toArray();

    return res.json({ activities: docs.map(serializeActivity) });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.post("/activities", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });

    const title = String(req.body?.title ?? "").trim();
    if (!title || title.length > 160) {
      return res.status(400).json({ error: "Activity title is required (max 160 characters)." });
    }

    const category = String(req.body?.category || "General").trim().slice(0, 40);
    const scheduledTime = String(req.body?.scheduled_time ?? "").trim().slice(0, 20);
    let priority = String(req.body?.priority || "normal").trim().toLowerCase();
    if (priority !== "low" && priority !== "normal" && priority !== "high") {
      priority = "normal";
    }
    const notes = String(req.body?.notes ?? "").trim().slice(0, 400);
    const dateStr = String(req.body?.date || formatDateYYYYMMDD()).trim().slice(0, 10);
    const now = new Date();

    const doc = {
      user_id: user.id,
      title,
      category,
      scheduled_time: scheduledTime,
      priority,
      notes,
      date: dateStr,
      completed: false,
      created_at: now,
      updated_at: now,
    };

    const db = await getDatabase();
    const result = await db.collection("farmer_activities").insertOne(doc);
    doc._id = result.insertedId;
    return res.status(201).json({ activity: serializeActivity(doc) });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.patch("/activities/:activityId", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!ObjectId.isValid(req.params.activityId)) {
      return res.status(400).json({ error: "Invalid activity id." });
    }
    const oid = new ObjectId(req.params.activityId);
    const db = await getDatabase();

    const updates = { updated_at: new Date() };
    for (const field of ["title", "category", "scheduled_time", "notes"]) {
      if (field in (req.body || {})) {
        updates[field] = String(req.body[field] ?? "").trim();
      }
    }
    if (
      "priority" in (req.body || {}) &&
      ["low", "normal", "high"].includes(req.body.priority)
    ) {
      updates.priority = req.body.priority;
    }
    if ("completed" in (req.body || {})) {
      updates.completed = Boolean(req.body.completed);
    }

    const doc = await db.collection("farmer_activities").findOneAndUpdate(
      { _id: oid, user_id: user.id },
      { $set: updates },
      { returnDocument: "after" },
    );
    if (!doc) return res.status(404).json({ error: "Activity not found." });
    return res.json({ activity: serializeActivity(doc) });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

router.delete("/activities/:activityId", async (req, res) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required." });
    if (!ObjectId.isValid(req.params.activityId)) {
      return res.status(400).json({ error: "Invalid activity id." });
    }
    const oid = new ObjectId(req.params.activityId);
    const db = await getDatabase();
    const result = await db.collection("farmer_activities").deleteOne({ _id: oid, user_id: user.id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "Activity not found." });
    }
    return res.json({ status: "deleted" });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

export default router;
