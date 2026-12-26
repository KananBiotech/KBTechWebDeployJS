import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { checkPassword, makePassword } from "../src/lib/password.js";
import { resolveAnswerMode } from "../src/routes/ai.js";
import { buildAquacultureAdvisories } from "../src/lib/weather.js";

test("makePassword and checkPassword match Django PBKDF2-SHA256 format", () => {
  const hash = makePassword("StrongPass123!");
  assert.match(hash, /^pbkdf2_sha256\$\d+\$[A-Za-z0-9]+\$[A-Za-z0-9+/=]+$/);
  assert.equal(checkPassword("StrongPass123!", hash), true);
  assert.equal(checkPassword("WrongPass", hash), false);

  // Simulate an existing Python/Django PBKDF2-SHA256 hash
  const salt = "djangoSaltValue123456";
  const iterations = 1000;
  const derived = crypto.pbkdf2Sync("LegacyUser99", salt, iterations, 32, "sha256").toString("base64");
  const djangoHash = `pbkdf2_sha256$${iterations}$${salt}$${derived}`;
  assert.equal(checkPassword("LegacyUser99", djangoHash), true);
  assert.equal(checkPassword("OtherPass", djangoHash), false);
});

test("resolveAnswerMode routes company, aquaculture, and general queries", () => {
  assert.equal(resolveAnswerMode("Who are the directors of KBTech?"), "company");
  assert.equal(resolveAnswerMode("How do I manage ammonia in my pond?"), "aquaculture");
  assert.equal(resolveAnswerMode("Hello there"), "general");
});

test("buildAquacultureAdvisories generates heat and rain alerts", () => {
  const adv = buildAquacultureAdvisories(35, 88, 30, 12, "Heavy rain");
  const keys = adv.map((a) => a.key);
  assert.ok(keys.includes("oxygen"));
  assert.ok(keys.includes("rain"));
  assert.ok(keys.includes("wind"));
});
