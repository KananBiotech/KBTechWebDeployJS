import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env"), override: false });

const { default: app } = await import("./src/app.js");

const PORT = Number(process.env.PORT || 8000);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`KBTech Unified Backend (Main + RAG + Voice) running on http://localhost:${PORT}`);
});
