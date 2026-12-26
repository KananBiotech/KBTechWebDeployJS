import test from "node:test";
import assert from "node:assert/strict";
import { chunkPages } from "../src/lib/chunker.js";
import { buildGeminiContents, formatRagContext } from "../src/lib/promptBuilder.js";
import { parseCompanyPayload } from "../src/lib/loader.js";
import { shouldFailover } from "../src/lib/geminiClient.js";

test("chunkPages splits long text with overlap", () => {
  const text = "A".repeat(2500);
  const chunks = chunkPages([{ page: 1, text, source: "test.pdf" }], { size: 1000, overlap: 200 });
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].chunk_id, 0);
  assert.equal(chunks[0].text.length, 1000);
});

test("buildGeminiContents merges adjacent roles and strips leading model turn", () => {
  const contents = buildGeminiContents([
    { role: "assistant", content: "Old greeting" },
    { role: "user", content: "Hi" },
    { role: "user", content: "Tell me about KBTech" },
    { role: "assistant", content: "KBTech is Kanan Biotech." },
  ]);
  assert.equal(contents.length, 2);
  assert.equal(contents[0].role, "user");
  assert.match(contents[0].parts[0].text, /Hi\n\nTell me about KBTech/);
  assert.equal(contents[1].role, "model");
});

test("formatRagContext includes source, page, and score", () => {
  const ctx = formatRagContext([{ source: "guide.pdf", page: 4, score: 0.87, text: "DO > 5 mg/L" }]);
  assert.match(ctx, /guide\.pdf/);
  assert.match(ctx, /Page: 4/);
  assert.match(ctx, /87%/);
});

test("parseCompanyPayload resolves page URLs cleanly", () => {
  const docs = parseCompanyPayload(
    { pages: [{ title: "About", path: "/about", content: "Founded in 2021 by Arindam Mondal." }] },
    "company-knowledge.json",
    "https://kbtech.example/",
  );
  assert.equal(docs[0].source, "https://kbtech.example/about");
  assert.equal(docs[0].page, "About");
});

test("shouldFailover detects rate limits and key expiry", () => {
  assert.equal(shouldFailover(429, "Too Many Requests"), true);
  assert.equal(shouldFailover(400, "API_KEY_INVALID"), true);
  assert.equal(shouldFailover(400, "Malformed JSON payload"), false);
});
