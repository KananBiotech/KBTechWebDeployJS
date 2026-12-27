import express from "express";
import cors from "cors";
import authRouter, { contactSubmit } from "./routes/auth.js";
import aiRouter from "./routes/ai.js";
import dashboardRouter from "./routes/dashboard.js";
import voiceRouter from "./routes/voice.js";
import communityRouter from "./routes/community.js";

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

// Health check
app.get("/", (_req, res) => {
  res.json({ status: "ok", service: "KBTechBackend", runtime: "node" });
});
app.head("/", (_req, res) => {
  res.status(200).end();
});
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "KBTechBackend", runtime: "node" });
});

// Routes (Express matches both with and without trailing slash by default)
app.use("/api/auth", authRouter);
app.use("/api/ai", aiRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/voice", voiceRouter);
app.use("/api/community", communityRouter);
app.post("/api/contact", contactSubmit);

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
