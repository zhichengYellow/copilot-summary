import { CopilotSummaryConfig } from "./config";

export interface LlmSummary {
  overview: string[];
  conclusions: string[];
  highlights: string[];
  todos: string[];
}

export async function generateSummary(text: string, config: CopilotSummaryConfig): Promise<LlmSummary | null> {
  if (config.llmProvider === "none") {
    return null;
  }

  const endpoint = config.llmEndpoint?.trim();
  const model = config.llmModel?.trim();
  if (!endpoint || !model) {
    return null;
  }

  const prompt = buildPrompt(text);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const key = resolveApiKey(config);
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(buildPayload(model, prompt)),
    });

    if (!response.ok) {
      console.warn(`[copilot-summary] LLM request failed: ${response.status} ${response.statusText}`);
      const body = await safeReadText(response);
      if (body) {
        console.warn(`[copilot-summary] LLM error body: ${truncate(body, 500)}`);
      }
      return null;
    }

    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = extractText(data);
    if (!raw) {
      console.warn("[copilot-summary] LLM response missing content.");
      return null;
    }

    const parsed = safeParseJson(raw);
    if (!parsed) {
      console.warn("[copilot-summary] LLM JSON parse failed; falling back to heuristic.");
      return null;
    }

    return {
      overview: normalizeList(parsed.overview),
      conclusions: normalizeList(parsed.conclusions),
      highlights: normalizeList(parsed.highlights),
      todos: normalizeList(parsed.todos),
    };
  } catch (error) {
    console.warn("[copilot-summary] LLM request error:", error);
    return null;
  }
}

function resolveApiKey(config: CopilotSummaryConfig): string {
  if (config.llmApiKey) {
    return config.llmApiKey;
  }
  if (config.llmApiKeyEnv) {
    return process.env[config.llmApiKeyEnv] ?? "";
  }
  return "";
}

function buildPayload(model: string, prompt: string): object {
  return {
    model,
    messages: [
      { role: "system", content: "你是中文技术文档助手。" },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  };
}

function extractText(data: { choices?: Array<{ message?: { content?: string } }> }): string | undefined {
  return data.choices?.[0]?.message?.content?.trim();
}

function buildPrompt(text: string): string {
  return [
    "你是中文技术文档助手。请根据以下对话内容，输出 JSON，字段包含：overview、conclusions、highlights、todos。",
    "每个字段值为数组，数组内为简短中文要点（不超过 25 个字）。",
    "不要输出除 JSON 之外的任何内容。",
    "对话内容如下：",
    text,
  ].join("\n");
}

function safeParseJson(raw: string): Partial<LlmSummary> | null {
  const direct = tryParseJson(raw);
  if (direct) {
    return direct;
  }
  const fenced = extractFencedJson(raw);
  if (fenced) {
    const parsed = tryParseJson(fenced);
    if (parsed) {
      return parsed;
    }
  }
  const sliced = extractJsonSlice(raw);
  if (sliced) {
    return tryParseJson(sliced);
  }
  return null;
}

function tryParseJson(raw: string): Partial<LlmSummary> | null {
  try {
    return JSON.parse(raw) as Partial<LlmSummary>;
  } catch {
    return null;
  }
}

function extractFencedJson(raw: string): string | null {
  const match = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (!match) {
    return null;
  }
  return match[1]?.trim() ?? null;
}

function extractJsonSlice(raw: string): string | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  return raw.slice(start, end + 1).trim();
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "";
  }
}

function truncate(input: string, maxLength: number): string {
  if (input.length <= maxLength) {
    return input;
  }
  return `${input.slice(0, maxLength)}...`;
}

function normalizeList(input: unknown): string[] {
  if (Array.isArray(input)) {
    return input.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof input === "string") {
    return input
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*]\s+/, "").trim())
      .filter(Boolean);
  }
  return [];
}
