import test from "node:test";
import assert from "node:assert/strict";
import { classifyQuestion, normalizeQuestionKey } from "../src/genAI/questionClassifier.js";
import { cleanTextForSpeech } from "../src/genAI/tts.js";
import { pickRandomAnswer } from "../src/genAI/memoryStore.js";

test("classifyQuestion separates daily_dynamic, session_dynamic, static, and off_topic", () => {
  assert.equal(classifyQuestion("What is the weather at my pond today?"), "daily_dynamic");
  assert.equal(classifyQuestion("আজকের আবহাওয়া কেমন?"), "daily_dynamic");
  assert.equal(classifyQuestion("Hello, what are my pending tasks?"), "session_dynamic");
  assert.equal(classifyQuestion("What is the ideal dissolved oxygen for rohu carp?"), "static");
  assert.equal(classifyQuestion("Write javascript code to sort an array"), "off_topic");
  assert.equal(classifyQuestion("Who won the cricket match yesterday?"), "off_topic");
});

test("normalizeQuestionKey preserves Bengali/Hindi matras and strips punctuation", () => {
  const k1 = normalizeQuestionKey("পুকুরের জলের পিএইচ কত?");
  const k2 = normalizeQuestionKey("  পুকুরের   জলের পিএইচ কত  ");
  assert.equal(k1, k2);
  assert.equal(k1.length, 24);
});

test("cleanTextForSpeech removes markdown and URLs", () => {
  const out = cleanTextForSpeech("**Check pH** at https://example.com #pond `now`");
  assert.equal(out, "Check pH at pond now");
});

test("pickRandomAnswer returns one of the variations", () => {
  const list = ["A", "B", "C"];
  assert.ok(list.includes(pickRandomAnswer(list)));
  assert.equal(pickRandomAnswer([]), "");
});
