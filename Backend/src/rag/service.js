import {
  configuredGeminiKeyEntries,
  getEmbeddingDimensions,
  getEmbeddingModel,
  getGenerationModel,
} from "./geminiClient.js";
import { getResponseWithFailover } from "./llm.js";
import { getAppDatabase } from "./ragMongo.js";
import { RAGPipeline } from "./pipeline.js";
import {
  COMPANY_SYSTEM_PROMPT,
  GENERAL_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
} from "./promptBuilder.js";

let pipeline = null;
let initPromise = null;

export async function getRagResources() {
  if (!pipeline) {
    pipeline = new RAGPipeline();
    initPromise = pipeline.initialize();
  }
  if (initPromise) {
    await initPromise;
  }
  return pipeline;
}

export function resolveServerUrl(req) {
  const envUrl =
    process.env.BACKEND_URL ||
    process.env.RAG_SERVER_URL ||
    process.env.SERVER_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  if (envUrl) return envUrl.trim();
  const host = req?.get?.("host");
  if (host) return `${req.protocol || "https"}://${host}`;
  return (process.env.COMPANY_WEBSITE_URL || "https://kbtech-3.onrender.com/").trim();
}

export async function runRagChat({
  message,
  history = [],
  userId = null,
  answerMode = "general",
  language = "en",
  serverUrl = "",
}) {
  if (!message) {
    return { status: 400, body: { error: "Message is required" } };
  }
  if (answerMode !== "aquaculture" && answerMode !== "company" && answerMode !== "general") {
    return { status: 400, body: { error: "Invalid answer mode" } };
  }

  const apiKeys = configuredGeminiKeyEntries();
  if (!apiKeys.length) {
    return {
      status: 500,
      body: {
        error: "RAG Gemini API key is not configured. Check RagBackendAI_apiKey1..5 in Backend/.env.",
      },
    };
  }

  // 1. Retrieve context (gracefully proceed if vector store is warming/unavailable)
  let ragResults = [];
  try {
    const rag = await getRagResources();
    if (rag.isReady()) {
      ragResults = await rag.query(message);
    }
  } catch (retrievalErr) {
    console.warn("[RAG Service] Retrieval warning:", retrievalErr.message);
  }

  // 2. Choose prompt mode
  let systemPrompt = GENERAL_SYSTEM_PROMPT;
  if (answerMode === "company") systemPrompt = COMPANY_SYSTEM_PROMPT;
  else if (answerMode === "aquaculture") systemPrompt = SYSTEM_PROMPT;

  const lang = String(language || "en").trim().toLowerCase();
  if (lang === "bn") {
    systemPrompt += "\n\nIMPORTANT: The user selected Bengali. Reply ENTIRELY in natural Bengali (বাংলা script).";
  } else if (lang === "hi") {
    systemPrompt += "\n\nIMPORTANT: The user selected Hindi. Reply ENTIRELY in natural Hindi (हिन्दी script).";
  }

  // 3. Generate reply via Gemini 5-key failover (RagBackendAI_apiKey1..5)
  const conversation = [...(Array.isArray(history) ? history : []), { role: "user", content: message }];
  const { reply, error } = await getResponseWithFailover({
    apiKeys,
    conversation,
    ragResults,
    systemPrompt,
    serverUrl,
  });
  if (error) {
    return { status: 500, body: { error } };
  }

  // 4. Compact audit record for authenticated users
  if (userId) {
    try {
      const db = await getAppDatabase();
      if (db) {
        await db.collection("ai_requests").insertOne({
          user_id: String(userId),
          question: message,
          response: reply,
          model: getGenerationModel(),
          created_at: new Date(),
        });
      }
    } catch {
      // Non-fatal
    }
  }

  return {
    status: 200,
    body: {
      reply,
      rag_results: ragResults,
      model: getGenerationModel(),
    },
  };
}

export async function getRagStatus() {
  const rag = await getRagResources();
  return {
    ready: rag.isReady(),
    chunks: rag.totalChunks,
    status: rag.statusMsg,
    provider: "gemini",
    generation_model: getGenerationModel(),
    embedding_model: getEmbeddingModel(),
    embedding_dimensions: getEmbeddingDimensions(),
    configured_keys: configuredGeminiKeyEntries().length,
  };
}
