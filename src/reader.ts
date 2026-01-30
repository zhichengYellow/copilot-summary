import * as fs from "fs/promises";
import * as path from "path";
import { ChatMessage, ChatSession } from "./types";

const CONTENT_KEYS = new Set(["content", "text", "body", "message", "value", "markdown", "response"]);

export async function readChatSession(filePath: string): Promise<ChatSession | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const data = JSON.parse(raw) as unknown;
    const messages = extractMessages(data);
    if (!messages.length) {
      return null;
    }

    const createdAt = pickFirstDate(data, ["createdAt", "created", "timestamp", "created_time", "createdTime"]);
    const updatedAt = pickFirstDate(data, ["updatedAt", "updated", "lastUpdated", "updated_time", "updatedTime"]);

    return {
      id: pickString(data, ["id", "sessionId", "chatId"]) ?? path.basename(filePath),
      createdAt,
      updatedAt,
      messages,
      sourceFile: filePath,
    };
  } catch {
    return null;
  }
}

function extractMessages(data: unknown): ChatMessage[] {
  if (!data || typeof data !== "object") {
    return [];
  }
  const root = data as Record<string, unknown>;

  if (Array.isArray(root.requests)) {
    const parsed = parseRequests(root.requests);
    if (parsed.length) {
      return parsed;
    }
  }

  const directArrays = ["messages", "chatMessages", "turns", "items", "entries", "responses"];

  for (const key of directArrays) {
    const candidate = root[key];
    if (Array.isArray(candidate)) {
      const parsed = parseMessageArray(candidate);
      if (parsed.length) {
        return parsed;
      }
    }
  }

  return collectMessagesRecursive(root);
}

function parseMessageArray(items: unknown[]): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    const content = pickString(obj, ["content", "text", "body", "message", "value", "markdown", "response"]);
    if (content) {
      messages.push({
        role: pickString(obj, ["role", "author", "sender", "type"]),
        content,
        createdAt: pickFirstDate(obj, ["createdAt", "timestamp", "created_time"]),
      });
      continue;
    }

    const nested = extractMessages(obj);
    for (const msg of nested) {
      messages.push(msg);
    }
  }
  return dedupeMessages(messages);
}

function parseRequests(items: unknown[]): ChatMessage[] {
  const messages: ChatMessage[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    const userMessage = extractRequestMessage(obj);
    if (userMessage) {
      messages.push({ role: "user", content: userMessage });
    }

    const response = obj["response"];
    if (Array.isArray(response)) {
      for (const entry of response) {
        if (!entry || typeof entry !== "object") {
          continue;
        }
        const content = extractResponseMessage(entry as Record<string, unknown>);
        if (content) {
          messages.push({ role: "assistant", content });
        }
      }
    }
  }
  return dedupeMessages(messages);
}

function extractRequestMessage(obj: Record<string, unknown>): string | undefined {
  const message = obj["message"];
  if (!message || typeof message !== "object") {
    return undefined;
  }
  const record = message as Record<string, unknown>;
  const directText = pickString(record, ["text", "content", "message"]);
  const parts = record["parts"];
  const partTexts: string[] = [];
  if (Array.isArray(parts)) {
    for (const part of parts) {
      if (!part || typeof part !== "object") {
        continue;
      }
      const text = pickString(part as Record<string, unknown>, ["text", "content", "value"]);
      if (text) {
        partTexts.push(text);
      }
    }
  }
  const combined = [directText, ...partTexts].filter(Boolean).join("\n").trim();
  return combined.length ? combined : undefined;
}

function extractResponseMessage(obj: Record<string, unknown>): string | undefined {
  const kind = pickString(obj, ["kind"]);
  const value = pickString(obj, ["value", "content", "text"]);
  if (!value) {
    return undefined;
  }

  if (!kind) {
    return value;
  }

  const allowedKinds = new Set(["markdown", "text", "final", "response", "assistant", "assistantMessage", "message"]);
  if (allowedKinds.has(kind)) {
    return value;
  }

  return undefined;
}

function collectMessagesRecursive(node: Record<string, unknown>, depth = 0): ChatMessage[] {
  if (depth > 6) {
    return [];
  }
  const messages: ChatMessage[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === "string" && CONTENT_KEYS.has(key)) {
      messages.push({ content: value });
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === "object") {
          messages.push(...collectMessagesRecursive(item as Record<string, unknown>, depth + 1));
        }
      }
    } else if (value && typeof value === "object") {
      messages.push(...collectMessagesRecursive(value as Record<string, unknown>, depth + 1));
    }
  }
  return dedupeMessages(messages);
}

function pickString(obj: unknown, keys: string[]): string | undefined {
  if (!obj || typeof obj !== "object") {
    return undefined;
  }
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length) {
      return value.trim();
    }
  }
  return undefined;
}

function pickFirstDate(obj: unknown, keys: string[]): string | number | undefined {
  const str = pickString(obj, keys);
  if (str) {
    return str;
  }
  if (!obj || typeof obj !== "object") {
    return undefined;
  }
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number") {
      return value;
    }
  }
  return undefined;
}

function dedupeMessages(items: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  const deduped: ChatMessage[] = [];
  for (const item of items) {
    const key = `${item.role ?? ""}:${item.content}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  return deduped;
}
