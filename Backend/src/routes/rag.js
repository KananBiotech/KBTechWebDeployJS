import { Router } from "express";
import { getRagStatus, resolveServerUrl, runRagChat } from "../rag/service.js";

const router = Router();

// Direct RagBackendAI endpoint compatibility: POST /api/chat
router.post("/chat", async (req, res) => {
  try {
    const data = req.body || {};
    const result = await runRagChat({
      message: data.message,
      history: Array.isArray(data.history) ? data.history : [],
      userId: data.user_id || null,
      answerMode: data.answer_mode || "general",
      language: data.language || "en",
      serverUrl: resolveServerUrl(req),
    });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

// Direct RagBackendAI endpoint compatibility: GET /api/status
router.get("/status", async (_req, res) => {
  try {
    return res.json(await getRagStatus());
  } catch (err) {
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

export default router;
