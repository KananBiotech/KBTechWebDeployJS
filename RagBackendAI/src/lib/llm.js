import { MAX_TOKENS, TEMPERATURE } from "../config.js";
import {
  configuredGeminiKeyEntries,
  generateText,
  getGenerationModel,
} from "./geminiClient.js";
import {
  buildGeminiContents,
  buildGeminiSystemInstruction,
  SYSTEM_PROMPT,
} from "./promptBuilder.js";

export async function getResponseWithFailover({
  apiKeys = null,
  conversation = [],
  ragResults = [],
  model = null,
  systemPrompt = SYSTEM_PROMPT,
  serverUrl = "",
}) {
  const keyList = apiKeys ?? configuredGeminiKeyEntries();
  const systemInstruction = buildGeminiSystemInstruction(systemPrompt, ragResults);
  const contents = buildGeminiContents(conversation);
  if (!contents.length) {
    return { reply: "", error: "Conversation message is empty." };
  }
  return generateText({
    systemPrompt: systemInstruction,
    contents,
    apiKeys: keyList,
    model: model || getGenerationModel(),
    temperature: TEMPERATURE,
    maxOutputTokens: MAX_TOKENS,
    serverUrl,
  });
}
