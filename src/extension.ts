import * as vscode from "vscode";
import * as fs from "fs/promises";
import * as crypto from "crypto";
import { getConfig } from "./config";
import { loadCheckpoint, saveCheckpoint } from "./checkpoint";
import { expandGlobs } from "./globber";
import { readChatSession } from "./reader";
import { sanitize } from "./sanitize";
import { classify } from "./classify";
import { writeMarkdown } from "./writer";
import { generateSummary } from "./llm";
import { ChatSession } from "./types";

export function activate(context: vscode.ExtensionContext) {
  console.log("[copilot-summary] extension activated");
  const command = vscode.commands.registerCommand("copilotSummary.exportToHexo", async () => {
    console.log("[copilot-summary] export command invoked");
    const config = getConfig();
    const checkpoint = config.useCheckpoint
      ? await loadCheckpoint(config.lastCheckpointPath)
      : { lastProcessedAt: 0, exportedSessions: {} };
    const files = await expandGlobs(config.chatSessionGlobs);

    console.log(`[copilot-summary] matched ${files.length} session files`);

    let latestProcessedAt = checkpoint.lastProcessedAt;
    let outputCount = 0;
    let updatedCount = 0;

    const candidates: Array<{
      file: string;
      mtimeMs: number;
      session: ChatSession;
      sessionKey: string;
      sessionStamp: number;
      sanitized: string;
      contentHash: string;
    }> = [];
    let checkpointDirty = false;

    for (const file of files) {
      const stat = await fs.stat(file);

      const session = await readChatSession(file);
      if (!session) {
        continue;
      }

      const sessionKey = session.id ?? session.sourceFile;
      const sessionStamp = getSessionStamp(session, stat.mtimeMs);
      const combined = session.messages.map((msg) => `${msg.role ?? ""} ${msg.content}`.trim()).join("\n");
      const sanitized = sanitize(combined);
      const contentHash = hashContent(sanitized);

      if (config.useCheckpoint && checkpoint.exportedSessions) {
        const previous = checkpoint.exportedSessions[sessionKey];
        if (previous && previous.hash && previous.hash === contentHash) {
          continue;
        }
        if (previous && previous.stamp >= sessionStamp && previous.hash === contentHash) {
          continue;
        }
      }

      candidates.push({ file, mtimeMs: stat.mtimeMs, session, sessionKey, sessionStamp, sanitized, contentHash });
    }

    const latestStamp = candidates.reduce((max, item) => Math.max(max, item.sessionStamp), 0);

    for (const item of candidates) {
      const { mtimeMs, session, sessionKey, sessionStamp, sanitized, contentHash } = item;
      const classification = classify(sanitized);
      const shouldUseLlm =
        config.llmProvider === "openai" &&
        config.llmScope !== "none" &&
        (config.llmScope === "all" || sessionStamp === latestStamp);
      const llmSummary = shouldUseLlm ? await generateSummary(sanitized, config) : null;
      const summaryLines = llmSummary?.overview?.length ? llmSummary.overview : buildSummaryLines(session, 3);
      const highlights = llmSummary?.highlights?.length ? llmSummary.highlights : buildHighlights(session, 5);
      const conclusions = llmSummary?.conclusions?.length
        ? llmSummary.conclusions
        : buildConclusions(session, highlights, 3);
      const todos = llmSummary?.todos?.length ? llmSummary.todos : buildTodos(session, 3);
      const summarySource = llmSummary ? "openai" : "heuristic";

      const result = await writeMarkdown(session, {
        outputDir: config.outputTarget === "markdown" ? config.markdownOutputDir : config.hexoOutputDir,
        outputTarget: config.outputTarget,
        classification,
        date: new Date(mtimeMs),
        summarySource,
        summaryLines,
        conclusions,
        highlights,
        todos,
        slugSource: `${summaryLines.join(" ")} ${highlights.join(" ")} ${conclusions.join(" ")}`,
      });

      if (result.created) {
        outputCount += 1;
      } else if (result.written) {
        updatedCount += 1;
      }
      latestProcessedAt = Math.max(latestProcessedAt, mtimeMs);
      if (config.useCheckpoint && checkpoint.exportedSessions) {
        checkpoint.exportedSessions[sessionKey] = { stamp: sessionStamp, hash: contentHash };
        checkpointDirty = true;
      }
    }

    if (config.useCheckpoint && (latestProcessedAt !== checkpoint.lastProcessedAt || checkpointDirty)) {
      await saveCheckpoint(config.lastCheckpointPath, {
        lastProcessedAt: latestProcessedAt,
        exportedSessions: checkpoint.exportedSessions ?? {},
      });
    }

    console.log(`[copilot-summary] export done, created ${outputCount}, updated ${updatedCount}`);
    const targetLabel = config.outputTarget === "markdown" ? "Markdown" : "Hexo";
    vscode.window.showInformationMessage(
      `Copilot Summary: 新增 ${outputCount}，更新 ${updatedCount} 个会话到 ${targetLabel}。`,
    );
  });

  context.subscriptions.push(command);
}

export function deactivate() {
  // no-op
}

function buildSummaryLines(
  session: { messages: { content: string; role?: string }[] },
  maxLines: number,
): string[] {
  const candidates = collectCandidates(session, "user");
  const lines = pickDistinct(candidates, 140, maxLines);
  return lines.length ? lines : ["..."];
}

function buildHighlights(
  session: { messages: { content: string; role?: string }[] },
  maxLines: number,
): string[] {
  let candidates = collectCandidates(session, "assistant");
  if (!candidates.length) {
    candidates = collectCandidates(session, undefined);
  }
  const lines = pickDistinct(candidates, 220, maxLines);
  return lines.length ? lines : ["..."];
}

function buildConclusions(
  session: { messages: { content: string; role?: string }[] },
  highlights: string[],
  maxLines: number,
): string[] {
  const assistantCandidates = collectCandidates(session, "assistant");
  const picked = pickDistinct(assistantCandidates, 160, maxLines);
  if (picked.length) {
    return picked;
  }
  const fallback = highlights.slice(0, maxLines);
  return fallback.length ? fallback : ["..."];
}

function buildTodos(session: { messages: { content: string; role?: string }[] }, maxLines: number): string[] {
  const candidates = collectCandidates(session, "user");
  const todoCandidates = candidates.filter((line) => /(需要|待|TODO|下一步|请|要)/.test(line));
  const picked = pickDistinct(todoCandidates, 140, maxLines);
  if (picked.length) {
    return picked;
  }
  const fallback = pickDistinct(candidates, 140, maxLines);
  return fallback.length ? fallback : ["..."];
}

function collectCandidates(
  session: { messages: { content: string; role?: string }[] },
  role?: string,
): string[] {
  const candidates: string[] = [];
  for (const msg of session.messages) {
    if (role && msg.role && msg.role !== role) {
      continue;
    }
    const lines = splitLines(msg.content);
    const merged = mergeShortLines(lines);
    for (const line of merged) {
      const cleaned = normalizeLine(line);
      for (const sentence of splitSentences(cleaned)) {
        const trimmed = sentence.trim();
        if (!trimmed) {
          continue;
        }
        if (isNoise(trimmed) || isHeadingLike(trimmed) || isBlacklistedContent(trimmed)) {
          continue;
        }
        candidates.push(trimmed);
      }
    }
  }
  return candidates;
}

function pickDistinct(candidates: string[], maxLen: number, maxLines: number): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    lines.push(truncate(candidate, maxLen));
    if (lines.length >= maxLines) {
      break;
    }
  }
  return lines;
}

function splitLines(input: string): string[] {
  const rawLines = input.split(/\r?\n/).map((line) => line.replace(/^[-*]\s+/, "").trim());
  const exploded: string[] = [];
  for (const line of rawLines) {
    if (!line) {
      continue;
    }
    if (line.startsWith("---")) {
      continue;
    }
    const normalized = line.replace(/[。；]\s*[-–]\s+/g, "。 ");
    const parts = normalized
      .split(/\s+[–-]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      exploded.push(...parts);
      continue;
    }
    exploded.push(line.trim());
  }
  return exploded.filter(Boolean);
}

function mergeShortLines(lines: string[], minLength = 18): string[] {
  const merged: string[] = [];
  let buffer = "";
  for (const line of lines) {
    if (buffer && buffer.trim() === line.trim()) {
      continue;
    }
    const startsNewItem = /^\d+[.)]/.test(line) || /^[一二三四五六七八九十]、/.test(line);
    const shouldAppend =
      buffer &&
      !startsNewItem &&
      (line.length < 8 || buffer.length < minLength || !endsWithTerminalPunctuation(buffer));
    if (shouldAppend) {
      buffer = `${buffer} ${line}`.trim();
    } else {
      if (buffer) {
        merged.push(buffer);
      }
      buffer = line;
    }
  }
  if (buffer) {
    merged.push(buffer);
  }
  return merged;
}

function endsWithTerminalPunctuation(input: string): boolean {
  return /[。！？!?…]$/.test(input);
}

function normalizeLine(input: string): string {
  return input
    .replace(/^---+\s*$/u, "")
    .replace(/^\*\*[^*]+\*\*\s*/u, "")
    .replace(/\*\*(提示词|需要输出|目标|默认路径|配置项|自动分类|脱敏|Markdown 模板)[^*]*\*\*/giu, "")
    .replace(/\s+-\s*$/u, "")
    .replace(/\s+/g, " ")
    .replace(/\u00a0/g, " ")
    .trim();
}

function isNoise(input: string): boolean {
  if (input.length < 6) {
    return true;
  }
  if (input.startsWith("```") || input.startsWith("---")) {
    return true;
  }
  if (/^title:\s+/i.test(input) || /^date:\s+/i.test(input)) {
    return true;
  }
  if (input.includes("{" ) && input.includes("}")) {
    return input.length < 20;
  }
  if (/^tags?:\s*$/i.test(input) || /^categories?:\s*$/i.test(input)) {
    return true;
  }
  if (/^\d+[.)]\s+/.test(input) || /^[一二三四五六七八九十]、/.test(input)) {
    return true;
  }
  return false;
}

function isHeadingLike(input: string): boolean {
  if (/^#+\s+/.test(input)) {
    return true;
  }
  if (/^\*\*[^*]+\*\*[:：]?$/u.test(input)) {
    return true;
  }
  if (/^(提示词|需要输出|目标|默认路径|配置项|自动分类|脱敏|Markdown 模板|本次问题概览|关键结论|重要片段|后续待办|下一步建议)[:：]?$/i.test(input)) {
    return true;
  }
  if (/^(提示词|需要输出|目标|默认路径|配置项|自动分类|脱敏|Markdown 模板)[:：]/i.test(input)) {
    return true;
  }
  if (/(提示词|需要输出|目标|默认路径|配置项|自动分类|脱敏|Markdown 模板)[:：]/i.test(input)) {
    return true;
  }
  return false;
}

function isBlacklistedContent(input: string): boolean {
  return /(提示词|可直接粘贴|需要输出|默认路径|配置项|自动分类|脱敏|Markdown 模板|已确认方案如下|新增文件如下|下一步建议|继续第\s*2\s*步|我会校准|commands? \+ configuration|activationEvents|fast-glob)/i.test(
    input,
  );
}

function splitSentences(input: string): string[] {
  const parts = input.split(/(?<=[。！？!?…])\s+/u).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [input];
}

function truncate(input: string, maxLength: number): string {
  if (input.length <= maxLength) {
    return input;
  }
  return `${input.slice(0, maxLength - 1)}…`;
}

function hashContent(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex");
}

function getSessionStamp(session: { updatedAt?: string | number }, fallback: number): number {
  if (typeof session.updatedAt === "number") {
    return session.updatedAt;
  }
  if (typeof session.updatedAt === "string") {
    const parsed = Date.parse(session.updatedAt);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return fallback;
}
