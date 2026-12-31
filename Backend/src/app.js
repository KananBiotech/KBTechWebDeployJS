import express from "express";
import cors from "cors";
import authRouter, { contactSubmit } from "./routes/auth.js";
import aiRouter from "./routes/ai.js";
import dashboardRouter from "./routes/dashboard.js";
import voiceRouter from "./routes/voice.js";
import communityRouter from "./routes/community.js";
import ragRouter from "./routes/rag.js";
import pushRouter from "./routes/push.js";
import { isPushConfigured } from "./lib/push.js";
import {
  configuredGeminiKeyEntries as configuredRagKeyEntries,
  getEmbeddingDimensions,
  getEmbeddingModel,
  getGenerationModel as getRagGenerationModel,
} from "./rag/geminiClient.js";
import {
  configuredGeminiKeyEntries as configuredVoiceKeyEntries,
  getGenerationModel as getVoiceGenerationModel,
} from "./voice/geminiVoice.js";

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
      "X-Voice-Service-Secret",
    ],
    exposedHeaders: ["X-TTS-Voice"],
  }),
);

app.use(express.json({ limit: "4mb" }));
app.use(express.urlencoded({ extended: true }));

function healthPayload() {
  return {
    status: "ok",
    service: "KBTechUnifiedBackend",
    company: "Kanan Biotech Private Limited",
    runtime: "node",
    modules: {
      backend: {
        status: "ok",
        mongodb_configured: Boolean(process.env.MONGODB_URI),
        web_push_configured: isPushConfigured(),
      },
      rag: {
        status: "ok",
        service: "RagBackendAI",
        generation_model: getRagGenerationModel(),
        embedding_model: getEmbeddingModel(),
        embedding_dimensions: getEmbeddingDimensions(),
        configured_keys: configuredRagKeyEntries().length,
        rag_mongodb_configured: Boolean(process.env.RAG_MONGODB_URI),
      },
      voice: {
        status: "ok",
        service: "AI-VoiceAssistantDoctor",
        generation_model: getVoiceGenerationModel(),
        configured_keys: configuredVoiceKeyEntries().length,
      },
    },
  };
}

// Health check
app.get("/", (_req, res) => res.json(healthPayload()));
app.head("/", (_req, res) => res.status(200).end());
app.get("/health", (_req, res) => res.json(healthPayload()));
app.get("/favicon.ico", (_req, res) => res.status(204).end());

// Unified Routes (Express matches both with and without trailing slash by default)
app.use("/api/auth", authRouter);
app.use("/api/ai", aiRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/voice", voiceRouter);
app.use("/api/community", communityRouter);
app.use("/api/push", pushRouter);
app.post("/api/contact", contactSubmit);

// Direct RagBackendAI routes (/api/chat, /api/status)
app.use("/api", ragRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Global error handler (including malformed JSON body)
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  console.error("[KBTechBackend Error]", err);
  return res.status(500).json({ error: "Internal server error." });
});

export default app;
