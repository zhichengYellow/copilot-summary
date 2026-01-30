import fg from "fast-glob";

export async function expandGlobs(globs: string[]): Promise<string[]> {
  const files = await fg(globs, {
    dot: true,
    unique: true,
    onlyFiles: true,
    followSymbolicLinks: true,
  });
  return files;
}
