import crypto from "node:crypto";
import { Router } from "express";
import { sendAppScriptEmail } from "../lib/emailDelivery.js";
import { getDatabase, mongoErrorMessage } from "../lib/mongo.js";
import { checkPassword, makePassword } from "../lib/password.js";
import {
  cleanAddress,
  cleanAvatar,
  cleanLocation,
  createSession,
  extractToken,
  normalizeLanguage,
  publicUser,
  toIsoOrNull,
  tokenUrlSafe,
  validateEmail,
} from "../lib/authUtils.js";

const router = Router();

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const CONTACT_TOPICS = new Set([
  "General question",
  "Fish-health guidance",
  "Aquafarming partnership",
  "Research collaboration",
  "Product or medicine enquiry",
  "Website feedback",
  "Account help",
]);

function asDate(value) {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

async function sendOtp(db, email, purpose, name = "", signupData = null) {
  const now = new Date();
  const key = `${purpose}:${email}`;
  const existing = await db.collection("email_otps").findOne({ _id: key });
  const sentAt = asDate(existing?.sent_at);
  if (sentAt && now.getTime() - sentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    return {
      status: 429,
      body: { message: "Please wait before requesting another code." },
    };
  }

  const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  try {
    await sendAppScriptEmail({
      action: "send_otp",
      purpose,
      email,
      name,
      otp,
    });
  } catch (err) {
    console.error(`Could not send ${purpose} OTP to ${email}:`, err.message);
    return {
      status: 503,
      body: { message: "We could not send the verification email. Please try again later." },
    };
  }

  const document = {
    _id: key,
    email,
    purpose,
    otp_hash: makePassword(otp),
    created_at: now,
    sent_at: now,
    expires_at: new Date(now.getTime() + OTP_EXPIRY_MS),
    attempts: 0,
  };
  if (signupData) {
    document.signup_data = signupData;
  }
  await db.collection("email_otps").replaceOne({ _id: key }, document, { upsert: true });
  return {
    status: 200,
    body: { message: "A verification code has been sent to your email." },
  };
}

async function verifyOtp(db, email, purpose, otp) {
  const key = `${purpose}:${email}`;
  const record = await db.collection("email_otps").findOne({ _id: key });
  const expiresAt = asDate(record?.expires_at);
  if (!expiresAt || expiresAt.getTime() <= Date.now()) {
    await db.collection("email_otps").deleteOne({ _id: key });
    return {
      record: null,
      error: {
        status: 400,
        body: { message: "The code is invalid or expired. Request a new code." },
      },
    };
  }
  if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
    await db.collection("email_otps").deleteOne({ _id: key });
    return {
      record: null,
      error: {
        status: 429,
        body: { message: "Too many incorrect attempts. Request a new code." },
      },
    };
  }
  if (!checkPassword(String(otp ?? "").trim(), record.otp_hash || "")) {
    const attempts = (record.attempts || 0) + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await db.collection("email_otps").deleteOne({ _id: key });
      return {
        record: null,
        error: {
          status: 429,
          body: { message: "Too many incorrect attempts. Request a new code." },
        },
      };
    }
    await db.collection("email_otps").updateOne({ _id: key }, { $inc: { attempts: 1 } });
    return {
      record: null,
      error: { status: 400, body: { message: "The verification code is incorrect." } },
    };
  }
  return { record, error: null };
}

async function handleRegister(req, res) {
  const fields = req.body || {};
  const rawName = String(fields.name ?? "").trim();
  const spaceIdx = rawName.indexOf(" ");
  const firstFromName = spaceIdx === -1 ? rawName : rawName.slice(0, spaceIdx);
  const lastFromName = spaceIdx === -1 ? "" : rawName.slice(spaceIdx + 1).trim();

  const firstName = String(fields.firstName || firstFromName).trim();
  const lastName = String(fields.lastName || lastFromName).trim();

  const required = { email: "email", password: "password" };
  if (!firstName) required.name = "name";

  const missing = {};
  for (const [key, label] of Object.entries(required)) {
    if (!String(fields[key] ?? "").trim()) {
      const title = label.charAt(0).toUpperCase() + label.slice(1);
      missing[key] = [`${title} is required.`];
    }
  }
  if (Object.keys(missing).length > 0) {
    return res.status(400).json({ errors: missing });
  }

  const password = String(fields.password);
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({
      errors: { password: ["Password must be between 8 and 128 characters."] },
    });
  }

  const email = validateEmail(fields.email);
  if (!email) {
    return res.status(400).json({ errors: { email: ["Enter a valid email address."] } });
  }

  try {
    const db = await getDatabase();
    const existing = await db.collection("users").findOne({ email });
    if (existing) {
      return res.status(400).json({
        errors: { email: ["An account with this email already exists."] },
      });
    }

    const signupData = {
      first_name: firstName,
      last_name: lastName,
      email,
      password: makePassword(password),
      phone: String(fields.phone ?? "").trim(),
      state: String(fields.state ?? "").trim(),
      farm_type: String(fields.farmType ?? "").trim(),
    };

    const result = await sendOtp(db, email, "signup", firstName, signupData);
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
}

router.post("/signup", handleRegister);
router.post("/register", handleRegister);

router.post("/verify-signup-otp", async (req, res) => {
  const email = validateEmail(req.body?.email);
  const otp = String(req.body?.otp ?? "").trim();
  if (!email || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      message: "A valid email address and six-digit code are required.",
    });
  }
  try {
    const db = await getDatabase();
    const { record, error } = await verifyOtp(db, email, "signup", otp);
    if (error) return res.status(error.status).json(error.body);

    const signupData = record.signup_data;
    if (!signupData) {
      return res.status(400).json({
        message: "Signup verification has expired. Please register again.",
      });
    }

    const user = {
      _id: crypto.randomUUID(),
      ...signupData,
      role: "user",
      created_at: new Date(),
    };
    try {
      await db.collection("users").insertOne(user);
    } catch (err) {
      if (err?.code === 11000) {
        await db.collection("email_otps").deleteOne({ _id: record._id });
        return res.status(400).json({
          errors: { email: ["An account with this email already exists."] },
        });
      }
      throw err;
    }

    await db.collection("email_otps").deleteOne({ _id: record._id });
    const session = await createSession(user);
    return res.status(201).json({ status: 201, session, ...session });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

router.post("/forgot-password", async (req, res) => {
  const email = validateEmail(req.body?.email);
  if (!email) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  try {
    const db = await getDatabase();
    const user = await db.collection("users").findOne({ email });
    if (user) {
      const response = await sendOtp(db, email, "password_reset", user.first_name || "");
      if (response.status !== 200 && response.status !== 429) {
        return res.status(response.status).json(response.body);
      }
    }
    return res.json({
      message: "If an account exists for that email, a password reset code has been sent.",
    });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

router.post("/verify-reset-otp", async (req, res) => {
  const email = validateEmail(req.body?.email);
  const otp = String(req.body?.otp ?? "").trim();
  if (!email || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      message: "A valid email address and six-digit code are required.",
    });
  }
  try {
    const db = await getDatabase();
    const { record, error } = await verifyOtp(db, email, "password_reset", otp);
    if (error) return res.status(error.status).json(error.body);

    const resetToken = tokenUrlSafe(32);
    const tokenHash = crypto.createHash("sha256").update(resetToken, "utf8").digest("hex");
    await db.collection("password_resets").insertOne({
      _id: tokenHash,
      email,
      expires_at: new Date(Date.now() + 15 * 60 * 1000),
      created_at: new Date(),
    });
    await db.collection("email_otps").deleteOne({ _id: record._id });
    return res.json({
      reset_token: resetToken,
      message: "Code verified. Choose a new password.",
    });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

router.post("/reset-password", async (req, res) => {
  const resetToken = String(req.body?.reset_token ?? "").trim();
  const newPassword = String(req.body?.new_password ?? "");
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({
      message: "Password must be between 8 and 128 characters.",
    });
  }
  if (!resetToken) {
    return res.status(400).json({ message: "A valid password reset token is required." });
  }
  try {
    const db = await getDatabase();
    const tokenHash = crypto.createHash("sha256").update(resetToken, "utf8").digest("hex");
    const resetRecord = await db.collection("password_resets").findOne({
      _id: tokenHash,
      expires_at: { $gt: new Date() },
    });
    if (!resetRecord) {
      return res.status(400).json({
        message: "The reset link is invalid or expired. Request a new code.",
      });
    }
    const result = await db.collection("users").updateOne(
      { email: resetRecord.email },
      { $set: { password: makePassword(newPassword) } },
    );
    await db.collection("password_resets").deleteOne({ _id: resetRecord._id });
    if (!result.matchedCount) {
      return res.status(404).json({ message: "Account not found. Request a new reset code." });
    }
    return res.json({ message: "Your password has been updated. You can now sign in." });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

router.post("/login", async (req, res) => {
  const email = String(req.body?.email ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }
  try {
    const db = await getDatabase();
    const user = await db.collection("users").findOne({ email });
    if (!user || !checkPassword(password, user.password)) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    const session = await createSession(user);
    return res.json({ status: 200, session, ...session });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

router.put("/save_session", async (req, res) => {
  const token = req.body?.session;
  const userId = req.body?.userId;
  if (!token || !userId) {
    return res.status(400).json({ message: "Session and user ID are required." });
  }
  try {
    const db = await getDatabase();
    const user = await db.collection("users").findOne(
      { _id: String(userId) },
      { projection: { role: 1 } },
    );
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    await db.collection("sessions").updateOne(
      { token },
      {
        $set: {
          user_id: String(userId),
          token,
          role: user.role || "user",
          expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true },
    );
    return res.json({ status: 200, message: "Session saved." });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

async function sessionDetails(req, res) {
  const token = extractToken(req);
  try {
    const db = await getDatabase();
    const session = await db.collection("sessions").findOne({
      token,
      expires_at: { $gt: new Date() },
    });
    if (!session) {
      return res.status(401).json({ message: "Invalid or expired session." });
    }
    const user = await db.collection("users").findOne({ _id: session.user_id });
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    return res.json({
      user_id: session.user_id,
      role: session.role || "user",
      expires_at: toIsoOrNull(session.expires_at),
      user: publicUser(user),
    });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
}

router.get("/verify", sessionDetails);
router.get("/me", sessionDetails);

async function handleUserLocation(req, res) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }
  try {
    const db = await getDatabase();
    const session = await db.collection("sessions").findOne({
      token,
      expires_at: { $gt: new Date() },
    });
    if (!session) {
      return res.status(401).json({ message: "Invalid or expired session." });
    }
    const user = await db.collection("users").findOne({ _id: session.user_id });
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (req.method === "GET") {
      return res.json({
        location: user.location && typeof user.location === "object" ? cleanLocation(user.location) : null,
        user: publicUser(user),
      });
    }

    const location = cleanLocation(req.body);
    if (!location) {
      return res.status(400).json({
        message: "Please enter your area, district, or state (or use GPS).",
      });
    }

    if (!location.display_name) {
      const parts = [
        ...new Set(
          [location.area, location.city, location.district, location.state, location.country].filter(
            Boolean,
          ),
        ),
      ];
      location.display_name = parts.join(", ");
    }

    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { location, state: location.state, updated_at: new Date() } },
    );
    const updated = await db.collection("users").findOne({ _id: user._id });
    return res.json({
      message: "Location saved.",
      location,
      user: publicUser(updated),
    });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
}

router.get("/location", handleUserLocation);
router.post("/location", handleUserLocation);
router.put("/location", handleUserLocation);

async function handleUserProfile(req, res) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }
  try {
    const db = await getDatabase();
    const session = await db.collection("sessions").findOne({
      token,
      expires_at: { $gt: new Date() },
    });
    if (!session) {
      return res.status(401).json({ message: "Invalid or expired session." });
    }
    const user = await db.collection("users").findOne({ _id: session.user_id });
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (req.method === "GET") {
      return res.json({ user: publicUser(user) });
    }

    const body = req.body || {};
    const updates = { updated_at: new Date() };

    if (body.first_name !== undefined || body.firstName !== undefined) {
      const fn = String(body.first_name ?? body.firstName ?? "").trim().slice(0, 80);
      if (!fn) {
        return res.status(400).json({ message: "First name is required." });
      }
      updates.first_name = fn;
    }
    if (body.last_name !== undefined || body.lastName !== undefined) {
      updates.last_name = String(body.last_name ?? body.lastName ?? "").trim().slice(0, 80);
    }
    if (body.phone !== undefined) {
      const phone = String(body.phone ?? "").trim().slice(0, 25);
      const digits = phone.replace(/\D/g, "");
      if (phone && (digits.length < 7 || digits.length > 15)) {
        return res.status(400).json({ message: "Enter a valid mobile number." });
      }
      updates.phone = phone;
    }
    if (body.alt_phone !== undefined || body.altPhone !== undefined) {
      const alt = String(body.alt_phone ?? body.altPhone ?? "").trim().slice(0, 25);
      const digits = alt.replace(/\D/g, "");
      if (alt && (digits.length < 7 || digits.length > 15)) {
        return res.status(400).json({ message: "Enter a valid alternate/WhatsApp number." });
      }
      updates.alt_phone = alt;
    }
    if (body.farm_type !== undefined || body.farmType !== undefined) {
      updates.farm_type = String(body.farm_type ?? body.farmType ?? "").trim().slice(0, 60);
    }
    if (body.farm_name !== undefined || body.farmName !== undefined) {
      updates.farm_name = String(body.farm_name ?? body.farmName ?? "").trim().slice(0, 120);
    }
    if (body.bio !== undefined) {
      updates.bio = String(body.bio ?? "").trim().slice(0, 500);
    }
    if (body.gender !== undefined) {
      updates.gender = String(body.gender ?? "").trim().slice(0, 30);
    }
    if (body.dob !== undefined) {
      updates.dob = String(body.dob ?? "").trim().slice(0, 20);
    }
    if (body.language !== undefined) {
      updates.language = normalizeLanguage(body.language);
    }
    if (body.avatar !== undefined) {
      const rawAvatar = String(body.avatar ?? "").trim();
      if (rawAvatar && !cleanAvatar(rawAvatar)) {
        return res.status(400).json({
          message: "Profile photo must be JPG, PNG, or WebP and under 600 KB.",
        });
      }
      updates.avatar = cleanAvatar(rawAvatar);
    }
    if (body.address !== undefined) {
      const addr = cleanAddress(body.address);
      updates.address = addr;
      if (addr && (addr.area || addr.city || addr.district || addr.state)) {
        const prevLoc =
          user.location && typeof user.location === "object" ? user.location : {};
        const displayParts = [
          ...new Set(
            [addr.area || addr.city, addr.district, addr.state, addr.country].filter(Boolean),
          ),
        ];
        updates.location = cleanLocation({
          ...prevLoc,
          area: addr.area,
          city: addr.city,
          district: addr.district,
          state: addr.state,
          pincode: addr.pincode,
          country: addr.country || "India",
          display_name: displayParts.join(", "),
          source: prevLoc.source || "manual",
        });
        if (addr.state) updates.state = addr.state;
      }
    }

    await db.collection("users").updateOne({ _id: user._id }, { $set: updates });
    const updated = await db.collection("users").findOne({ _id: user._id });
    return res.json({
      message: "Account details saved.",
      user: publicUser(updated),
    });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
}

router.get("/profile", handleUserProfile);
router.post("/profile", handleUserProfile);
router.put("/profile", handleUserProfile);
router.patch("/profile", handleUserProfile);

async function handleUserLanguage(req, res) {
  try {
    const db = await getDatabase();
    const token = extractToken(req);
    const session = token
      ? await db.collection("sessions").findOne({ token, expires_at: { $gt: new Date() } })
      : null;

    const visitorId = String(req.query?.visitor_id ?? req.body?.visitor_id ?? "")
      .trim()
      .slice(0, 120);

    if (req.method === "GET") {
      if (session) {
        const user = await db.collection("users").findOne(
          { _id: session.user_id },
          { projection: { language: 1 } },
        );
        if (user?.language) {
          return res.json({ language: normalizeLanguage(user.language), stored_in: "user" });
        }
      }
      if (visitorId) {
        const doc = await db.collection("visitor_preferences").findOne({ _id: visitorId });
        if (doc?.language) {
          return res.json({ language: normalizeLanguage(doc.language), stored_in: "visitor" });
        }
      }
      return res.json({ language: "en", stored_in: "default" });
    }

    const lang = normalizeLanguage(req.body?.language);
    if (session) {
      await db.collection("users").updateOne(
        { _id: session.user_id },
        { $set: { language: lang, updated_at: new Date() } },
      );
      const updated = await db.collection("users").findOne({ _id: session.user_id });
      return res.json({
        language: lang,
        stored_in: "user",
        user: updated ? publicUser(updated) : null,
      });
    }

    if (visitorId) {
      const now = new Date();
      await db.collection("visitor_preferences").updateOne(
        { _id: visitorId },
        { $set: { language: lang, updated_at: now }, $setOnInsert: { created_at: now } },
        { upsert: true },
      );
      return res.json({ language: lang, stored_in: "visitor" });
    }

    return res.json({ language: lang, stored_in: "client_only" });
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
}

router.get("/language", handleUserLanguage);
router.post("/language", handleUserLanguage);
router.put("/language", handleUserLanguage);

router.delete("/logout", async (req, res) => {
  const token = extractToken(req);
  try {
    const db = await getDatabase();
    if (token) {
      await db.collection("sessions").deleteOne({ token });
    }
    return res.status(204).send();
  } catch (error) {
    return res.status(500).json({ message: mongoErrorMessage(error) });
  }
});

export async function contactSubmit(req, res) {
  const fields = req.body || {};
  const name = String(fields.name ?? "").trim();
  const email = validateEmail(fields.email);
  const phone = String(fields.phone ?? "").trim();
  const topic = String(fields.topic ?? "").trim();
  const message = String(fields.message ?? "").trim();

  const errors = {};
  if (name.length < 2 || name.length > 100) {
    errors.name = ["Name must be between 2 and 100 characters."];
  }
  if (!email) {
    errors.email = ["Enter a valid email address."];
  }
  const phoneDigits = phone.replace(/\D/g, "");
  if (phone.length > 30 || (phone && (phoneDigits.length < 7 || phoneDigits.length > 15))) {
    errors.phone = ["Enter a valid phone number."];
  }
  if (!CONTACT_TOPICS.has(topic)) {
    errors.topic = ["Choose a valid contact topic."];
  }
  if (message.length < 10 || message.length > 3000) {
    errors.message = ["Message must be between 10 and 3000 characters."];
  }
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ errors });
  }

  try {
    await sendAppScriptEmail({
      action: "contact",
      name,
      email,
      phone,
      topic,
      message,
    });
    return res.json({ message: "Your message has been sent to the KBTech team." });
  } catch (err) {
    console.error(`Could not send contact form message from ${email}:`, err.message);
    return res.status(503).json({
      message: "We could not send your message right now. Please try again later.",
    });
  }
}

export default router;
