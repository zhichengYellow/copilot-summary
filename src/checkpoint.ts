import * as fs from "fs/promises";
import * as path from "path";
import { Checkpoint } from "./types";

export async function loadCheckpoint(filePath: string): Promise<Checkpoint> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Checkpoint;
    if (typeof parsed.lastProcessedAt === "number") {
      return parsed;
    }
  } catch {
    // ignore missing or invalid file
  }
  return { lastProcessedAt: 0 };
}

export async function saveCheckpoint(filePath: string, checkpoint: Checkpoint): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(checkpoint, null, 2);
  await fs.writeFile(filePath, payload, "utf8");
}
