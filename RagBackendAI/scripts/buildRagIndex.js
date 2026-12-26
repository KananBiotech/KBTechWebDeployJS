import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", ".env"), override: false });

const { RAGPipeline } = await import("../src/lib/pipeline.js");

async function main() {
  const result = await new RAGPipeline().initialize({ forceRebuild: true });
  if (!result.success) {
    console.error(result.message);
    process.exit(1);
  }
  console.log(result.message);
  process.exit(0);
}

main();
