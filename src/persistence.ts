import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function writeReport(
  runDir: string,
  content: string,
): Promise<string> {
  await mkdir(runDir, { recursive: true });
  const path = join(runDir, "report.md");
  await writeFile(path, content, "utf8");
  return path;
}
