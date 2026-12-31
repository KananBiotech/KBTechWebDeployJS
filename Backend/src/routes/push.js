import { Router } from "express";
import { authenticatedUser } from "../lib/authUtils.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import {
  broadcastAppUpdatePush,
  getPublicVapidKey,
  isPushConfigured,
  isValidPushSubscription,
  removePushSubscription,
  savePushSubscription,
  sendPushToSubscriptions,
} from "../lib/push.js";

const router = Router();

// Public VAPID key so Android/iOS/Web apps can subscribe for background push
router.get("/public-key", (_req, res) => {
  return res.json({
    enabled: isPushConfigured(),
    publicKey: getPublicVapidKey(),
  });
});

// Save/update a phone's Web Push subscription (supports BOTH guests and signed-in users)
router.post("/subscribe", async (req, res) => {
  try {
    const subscription = req.body?.subscription;
    if (!isValidPushSubscription(subscription)) {
      return res.status(400).json({ error: "Valid push subscription is required." });
    }
    const viewer = await authenticatedUser(req).catch(() => null);
    const db = await getDatabase();
    await savePushSubscription(db, {
      subscription,
      userId: viewer?.id || null,
      userAgent: req.headers["user-agent"] || "",
      platform: req.body?.platform || "",
    });
    return res.json({ status: "subscribed", user_linked: Boolean(viewer?.id) });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// Remove a device's push subscription when notifications are turned off
router.post("/unsubscribe", async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || req.body?.subscription?.endpoint || "").trim();
    if (!endpoint) {
      return res.status(400).json({ error: "Subscription endpoint is required." });
    }
    const db = await getDatabase();
    await removePushSubscription(db, endpoint);
    return res.json({ status: "unsubscribed" });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// Send a real server-side background push test to the caller's device
router.post("/test", async (req, res) => {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        error: "Background push is not configured (set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY).",
      });
    }
    const subscription = req.body?.subscription;
    const endpoint = String(req.body?.endpoint || subscription?.endpoint || "").trim();
    const db = await getDatabase();

    let targetSubs = [];
    if (isValidPushSubscription(subscription)) {
      targetSubs = [{ endpoint: subscription.endpoint.trim(), keys: subscription.keys }];
    } else if (endpoint) {
      const doc = await db.collection("push_subscriptions").findOne({ _id: endpoint });
      if (doc) targetSubs = [doc];
    } else {
      const viewer = await authenticatedUser(req).catch(() => null);
      if (viewer?.id) {
        targetSubs = await db
          .collection("push_subscriptions")
          .find({ user_id: viewer.id })
          .toArray();
      }
    }

    if (!targetSubs.length) {
      return res.status(404).json({ error: "No active push subscription found for this device." });
    }

    const result = await sendPushToSubscriptions(db, targetSubs, {
      title: "Background Push Live! ✅",
      body: "You'll get fresh fish, order & app update alerts even when the app is closed.",
      tag: "kbtech-push-test",
      url: "/app?mode=app",
      type: "test",
      icon: "/kbtech-notif-icon-192.png",
      badge: "/kbtech-badge-96.png",
      renotify: true,
      actions: [
        { action: "open", title: "Open Market" },
        { action: "dismiss", title: "Dismiss" },
      ],
    });
    return res.json({ status: "sent", ...result });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

// Admin endpoint to broadcast an "App Update Ready" push to ALL phones even when closed
router.post("/broadcast-update", async (req, res) => {
  try {
    const providedSecret = String(
      req.headers["x-push-secret"] || req.body?.secret || "",
    ).trim();
    const validSecrets = [
      process.env.PUSH_ADMIN_SECRET,
      process.env.APP_SCRIPT_SECRET,
      process.env.SECRET_KEY,
    ]
      .map((s) => String(s || "").trim())
      .filter(Boolean);

    if (!providedSecret || !validSecrets.includes(providedSecret)) {
      return res.status(401).json({ error: "Unauthorized." });
    }
    if (!isPushConfigured()) {
      return res.status(503).json({ error: "VAPID keys are not configured." });
    }

    const db = await getDatabase();
    const result = await broadcastAppUpdatePush(db, {
      version: String(req.body?.version || "").trim(),
      title: String(req.body?.title || "").trim(),
      body: String(req.body?.body || "").trim(),
    });
    return res.json({ status: "broadcasted", ...result });
  } catch (err) {
    return res.status(500).json({ error: mongoErrorMessage(err) });
  }
});

export default router;
