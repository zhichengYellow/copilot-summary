import * as fs from "fs/promises";
import * as path from "path";
import { Checkpoint } from "./types";

export async function loadCheckpoint(filePath: string): Promise<Checkpoint> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Checkpoint;
    if (typeof parsed.lastProcessedAt === "number") {
      if (!parsed.exportedSessions || typeof parsed.exportedSessions !== "object") {
        return { ...parsed, exportedSessions: {} };
      }
      const normalized: Record<string, { stamp: number; hash: string }> = {};
      for (const [key, value] of Object.entries(parsed.exportedSessions)) {
        if (typeof value === "number") {
          normalized[key] = { stamp: value, hash: "" };
          continue;
        }
        if (value && typeof value === "object") {
          const stamp = typeof (value as { stamp?: unknown }).stamp === "number" ? (value as { stamp: number }).stamp : 0;
          const hash = typeof (value as { hash?: unknown }).hash === "string" ? (value as { hash: string }).hash : "";
          normalized[key] = { stamp, hash };
        }
      }
      return { ...parsed, exportedSessions: normalized };
    }
  } catch {
    // ignore missing or invalid file
  }
  return { lastProcessedAt: 0, exportedSessions: {} };
}

export async function saveCheckpoint(filePath: string, checkpoint: Checkpoint): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(checkpoint, null, 2);
  await fs.writeFile(filePath, payload, "utf8");
}
