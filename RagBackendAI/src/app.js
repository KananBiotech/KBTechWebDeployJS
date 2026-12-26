import express from "express";
import cors from "cors";
import {
  configuredGeminiKeyEntries,
  getEmbeddingDimensions,
  getEmbeddingModel,
  getGenerationModel,
} from "./lib/geminiClient.js";
import { getResponseWithFailover } from "./lib/llm.js";
import { getAppDatabase } from "./lib/mongo.js";
import { RAGPipeline } from "./lib/pipeline.js";
import {
  COMPANY_SYSTEM_PROMPT,
  GENERAL_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
} from "./lib/promptBuilder.js";

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Accept",
      "Authorization",
      "Content-Type",
      "User-Agent",
      "X-CSRFToken",
      "X-Requested-With",
    ],
  }),
);
app.use(express.json({ limit: "2mb" }));

let pipeline = null;
let initPromise = null;

async function getRagResources() {
  if (!pipeline) {
    pipeline = new RAGPipeline();
    initPromise = pipeline.initialize();
  }
  if (initPromise) {
    await initPromise;
  }
  return pipeline;
}

function resolveServerUrl(req) {
  const envUrl =
    process.env.RAG_SERVER_URL ||
    process.env.SERVER_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (envUrl) return envUrl.trim();
  const host = req.get("host");
  if (host) return `${req.protocol || "https"}://${host}`;
  return (process.env.COMPANY_WEBSITE_URL || "https://kbtech-3.onrender.com/").trim();
}

app.get("/", (_req, res) => res.json({ status: "ok", service: "RagBackendAI", runtime: "node" }));
app.head("/", (_req, res) => res.status(200).end());
app.get("/health", (_req, res) => res.json({ status: "ok", service: "RagBackendAI", runtime: "node" }));

app.post("/api/chat", async (req, res) => {
  try {
    const data = req.body || {};
    const userMessage = data.message;
    const history = Array.isArray(data.history) ? data.history : [];
    const userId = data.user_id;
    const answerMode = data.answer_mode || "general";

    if (!userMessage) {
      return res.status(400).json({ error: "Message is required" });
    }
    if (answerMode !== "aquaculture" && answerMode !== "company" && answerMode !== "general") {
      return res.status(400).json({ error: "Invalid answer mode" });
    }

    const apiKeys = configuredGeminiKeyEntries();
    if (!apiKeys.length) {
      return res.status(500).json({
        error: "Gemini API key is not configured. Check your .env file.",
      });
    }

    const serverUrl = resolveServerUrl(req);

    // 1. Retrieve context (gracefully proceed if vector store is warming/unavailable)
    let ragResults = [];
    try {
      const rag = await getRagResources();
      if (rag.isReady()) {
        ragResults = await rag.query(userMessage);
      }
    } catch (retrievalErr) {
      console.warn("[RAG API] Retrieval warning:", retrievalErr.message);
    }

    // 2. Choose prompt mode
    let systemPrompt = GENERAL_SYSTEM_PROMPT;
    if (answerMode === "company") systemPrompt = COMPANY_SYSTEM_PROMPT;
    else if (answerMode === "aquaculture") systemPrompt = SYSTEM_PROMPT;

    const language = String(data.language || "en").trim().toLowerCase();
    if (language === "bn") {
      systemPrompt += "\n\nIMPORTANT: The user selected Bengali. Reply ENTIRELY in natural Bengali (বাংলা script).";
    } else if (language === "hi") {
      systemPrompt += "\n\nIMPORTANT: The user selected Hindi. Reply ENTIRELY in natural Hindi (हिन्दी script).";
    }

    // 3. Generate reply via Gemini 4-key failover
    const conversation = [...history, { role: "user", content: userMessage }];
    const { reply, error } = await getResponseWithFailover({
      apiKeys,
      conversation,
      ragResults,
      systemPrompt,
      serverUrl,
    });
    if (error) {
      return res.status(500).json({ error });
    }

    // 4. Compact audit record for authenticated users
    if (userId) {
      try {
        const db = await getAppDatabase();
        if (db) {
          await db.collection("ai_requests").insertOne({
            user_id: String(userId),
            question: userMessage,
            response: reply,
            model: getGenerationModel(),
            created_at: new Date(),
          });
        }
      } catch {
        // Non-fatal
      }
    }

    return res.json({
      reply,
      rag_results: ragResults,
      model: getGenerationModel(),
    });
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.get("/api/status", async (_req, res) => {
  const rag = await getRagResources();
  return res.json({
    ready: rag.isReady(),
    chunks: rag.totalChunks,
    status: rag.statusMsg,
    provider: "gemini",
    generation_model: getGenerationModel(),
    embedding_model: getEmbeddingModel(),
    embedding_dimensions: getEmbeddingDimensions(),
    configured_keys: configuredGeminiKeyEntries().length,
  });
});

app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  console.error("[RagBackendAI Error]", err);
  return res.status(500).json({ error: "Internal server error." });
});

export default app;
