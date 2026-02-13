import * as fs from "fs/promises";
import * as path from "path";
import { ChatSession, ClassificationResult } from "./types";

export interface WriteOptions {
  outputDir: string;
  outputTarget: "hexo" | "markdown";
  classification: ClassificationResult;
  date: Date;
  summarySource: "openai" | "heuristic";
  summaryLines: string[];
  conclusions: string[];
  highlights: string[];
  todos: string[];
  slugSource?: string;
}

export interface WriteResult {
  path: string;
  written: boolean;
  created: boolean;
}

export async function writeMarkdown(session: ChatSession, options: WriteOptions): Promise<WriteResult> {
  const date = options.date;
  const dateStr = formatDate(date);
  const dateTimeStr = date.toISOString();
  const slug = buildSlug(options.slugSource ?? "", options.classification.tags);

  const content = options.outputTarget === "markdown"
    ? buildPlainMarkdown(options, dateStr, dateTimeStr)
    : buildHexoMarkdown(options, dateStr, dateTimeStr);

  await fs.mkdir(options.outputDir, { recursive: true });
  const filename = `copilot-summary-${dateStr}-${slug || session.id || "session"}.md`;
  const targetPath = path.join(options.outputDir, sanitizeFilename(filename));
  const existing = await readIfExists(targetPath);
  if (existing === content) {
    return { path: targetPath, written: false, created: false };
  }
  await fs.writeFile(targetPath, content, "utf8");
  return { path: targetPath, written: true, created: existing === null };
}

function buildHexoMarkdown(options: WriteOptions, dateStr: string, dateTimeStr: string): string {
  const tags = limitTags(["copilot", "agent", ...options.classification.tags]).map((t) => `  - ${t}`);
  const categories = options.classification.categories;
  return `---\n` +
    `title: Copilot Summary - ${dateStr}\n` +
    `date: ${dateTimeStr}\n` +
    `summary_source: ${options.summarySource}\n` +
    `tags:\n${tags.join("\n")}\n` +
    `categories:\n` +
    `  - ${categories[0] ?? "Agent"}\n` +
    `  - ${categories[1] ?? "Summary"}\n` +
    `---\n\n` +
    buildBody(options);
}

function buildPlainMarkdown(options: WriteOptions, dateStr: string, dateTimeStr: string): string {
  const tags = limitTags(["copilot", "agent", ...options.classification.tags]);
  const categories = options.classification.categories;
  const header = [
    `# Copilot Summary - ${dateStr}`,
    `- date: ${dateTimeStr}`,
    `- summary_source: ${options.summarySource}`,
    `- tags: ${tags.join(", ")}`,
    `- categories: ${(categories[0] ?? "Agent")}, ${(categories[1] ?? "Summary")}`,
  ].join("\n");
  return `${header}\n\n${buildBody(options)}`;
}

function buildBody(options: WriteOptions): string {
  return `## 本次问题概览\n` +
    `${options.summaryLines.map((line) => `- ${line}`).join("\n")}\n\n` +
    `## 关键结论\n` +
    `${options.conclusions.map((line) => `- ${line}`).join("\n")}\n\n` +
    `## 重要片段\n` +
    `${options.highlights.map((line) => `- ${line}`).join("\n")}\n\n` +
    `## 后续待办\n` +
    `${options.todos.map((line) => `- ${line}`).join("\n")}\n`;
}

async function readIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

function limitTags(tags: string[], maxTags = 6): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const tag of tags) {
    const key = tag.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(tag);
    if (output.length >= maxTags) {
      break;
    }
  }
  return output;
}

function formatDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._\-\u4e00-\u9fff]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildSlug(source: string, fallbackTags: string[], maxParts = 2): string {
  const keywords = extractKeywords(source);
  const parts = keywords.length ? keywords.slice(0, maxParts) : fallbackTags.slice(0, maxParts);
  const raw = parts.map((part) => part.toLowerCase()).join("-");
  const normalized = raw.replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  const trimmed = trimSlug(normalized, 24);
  return trimmed.replace(/-/g, "").length ? trimmed : "";
}

function trimSlug(slug: string, maxLength: number): string {
  if (slug.length <= maxLength) {
    return slug;
  }
  const cut = slug.slice(0, maxLength).replace(/-+$/g, "");
  return cut || slug.slice(0, maxLength);
}

function extractKeywords(source: string): string[] {
  const text = source.replace(/\s+/g, " ").trim();
  if (!text) {
    return [];
  }

  const stopwords = new Set([
    "copilot",
    "summary",
    "json",
    "session",
    "sessions",
    "chatsessions",
    "chat",
    "assistant",
    "user",
    "code",
    "vscode",
    "workspace",
    "workspacestorage",
    "storage",
    "file",
    "files",
    "path",
    "总结",
    "导出",
    "扩展",
    "命令",
    "输出",
    "执行",
    "生成",
    "文件",
    "提示",
    "路径",
    "目录",
    "文件夹",
  ]);

  const counts = new Map<string, number>();
  const wordMatches = text.match(/[A-Za-z0-9]{3,}/g) ?? [];
  for (const word of wordMatches) {
    const key = word.toLowerCase();
    if (stopwords.has(key)) {
      continue;
    }
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const cjkMatches = text.match(/[\u4e00-\u9fff]{2,}/g) ?? [];
  for (const word of cjkMatches) {
    if (stopwords.has(word)) {
      continue;
    }
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .slice(0, 8);
}
