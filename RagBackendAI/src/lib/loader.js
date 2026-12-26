import fs from "node:fs";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { getCompanyWebsiteUrl, LOCAL_COMPANY_KNOWLEDGE_FILE } from "../config.js";

function cleanText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/[^\x00-\x7F]+/g, " ")
    .trim();
}

function walkFiles(dirPath) {
  const out = [];
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out.sort();
}

export async function loadPdf(pdfPath, sourceName) {
  const pages = [];
  try {
    const buffer = fs.readFileSync(pdfPath);
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: false });
    const pageTexts = Array.isArray(text) ? text : [String(text || "")];
    pageTexts.forEach((raw, idx) => {
      const cleaned = cleanText(raw);
      if (cleaned.length > 50) {
        pages.push({ page: idx + 1, text: cleaned, source: sourceName });
      }
    });
  } catch (err) {
    console.warn(`[RAG Loader] Error reading PDF ${pdfPath}:`, err.message);
  }
  return pages;
}

export function parseCompanyPayload(payload, sourceLabel, websiteUrl = "") {
  const pages = payload && typeof payload === "object" ? payload.pages : null;
  if (!Array.isArray(pages) || !pages.length) {
    throw new Error(`Company knowledge at ${sourceLabel} must contain a non-empty pages list.`);
  }

  const baseUrl = String(websiteUrl || "").trim();
  return pages.map((item) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Invalid company knowledge entry at ${sourceLabel}.`);
    }
    const { title, content, path: pagePath } = item;
    if (typeof title !== "string" || !title.trim()) {
      throw new Error(`Company knowledge entry at ${sourceLabel} has no title.`);
    }
    if (typeof content !== "string" || !content.trim()) {
      throw new Error(`Company knowledge entry '${title}' at ${sourceLabel} has no content.`);
    }
    if (
      pagePath !== undefined &&
      pagePath !== null &&
      (typeof pagePath !== "string" || !pagePath.startsWith("/") || pagePath.startsWith("//"))
    ) {
      throw new Error(`Company knowledge entry '${title}' at ${sourceLabel} has an invalid page path.`);
    }

    let pageSource = sourceLabel;
    if (pagePath && baseUrl) {
      pageSource = new URL(pagePath.replace(/^\/+/, ""), `${baseUrl.replace(/\/+$/, "")}/`).toString();
    } else if (pagePath) {
      pageSource = pagePath;
    }

    return {
      page: title.trim(),
      text: cleanText(content),
      source: pageSource,
    };
  });
}

export function loadCompanyKnowledgeFile(filePath, websiteUrl = "") {
  const payload = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const docs = parseCompanyPayload(payload, String(filePath), websiteUrl);
  console.log(`[RAG Loader] Loaded ${docs.length} company pages from local file ${filePath}`);
  return docs;
}

export async function loadCompanyWebsite(websiteUrl) {
  if (!websiteUrl) return [];
  const knowledgeUrl = new URL(
    "company-knowledge.json",
    `${websiteUrl.replace(/\/+$/, "")}/`,
  ).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(knowledgeUrl, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    const docs = parseCompanyPayload(payload, knowledgeUrl, websiteUrl);
    console.log(`[RAG Loader] Loaded ${docs.length} company pages from ${knowledgeUrl}`);
    return docs;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadDataset(pdfDir, webLinksDir) {
  const allPages = [];
  const files = walkFiles(pdfDir);

  // 1. Load PDFs
  for (const filePath of files) {
    if (!filePath.toLowerCase().endsWith(".pdf")) continue;
    const relativeSource = path.relative(pdfDir, filePath);
    console.log(`[RAG Loader] Loading PDF: ${relativeSource}`);
    allPages.push(...(await loadPdf(filePath, relativeSource)));
  }

  // 2. Load WebLinks.txt files
  const linkFiles = fs.existsSync(webLinksDir)
    ? fs.statSync(webLinksDir).isDirectory()
      ? walkFiles(webLinksDir).filter((f) => path.basename(f).toLowerCase() === "weblinks.txt")
      : [webLinksDir]
    : [];

  for (const linkPath of linkFiles) {
    console.log(`[RAG Loader] Loading WebLinks: ${linkPath}`);
    const content = fs.readFileSync(linkPath, "utf8");
    if (content.trim()) {
      allPages.push({
        page: "Web",
        text: cleanText(content),
        source: path.relative(pdfDir, linkPath),
      });
    }
  }

  // 3. Load company knowledge JSON (local preferred, remote fallback)
  const websiteUrl = getCompanyWebsiteUrl();
  let companyPages = [];
  if (fs.existsSync(LOCAL_COMPANY_KNOWLEDGE_FILE)) {
    try {
      companyPages = loadCompanyKnowledgeFile(LOCAL_COMPANY_KNOWLEDGE_FILE, websiteUrl);
    } catch (err) {
      console.warn(`[RAG Loader] Error loading local company knowledge: ${err.message}`);
    }
  }
  if (!companyPages.length && websiteUrl) {
    try {
      companyPages = await loadCompanyWebsite(websiteUrl);
    } catch (err) {
      console.warn(`[RAG Loader] Error fetching remote company knowledge: ${err.message}`);
    }
  }
  allPages.push(...companyPages);

  return allPages;
}
