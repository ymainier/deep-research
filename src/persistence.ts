import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { NumberedSource } from "./citations.ts";
import type { Brief, CompressedFindings } from "./pipeline.ts";

export type RunState = {
  question: string;
  brief: Brief;
  plan: { subtopics: string[] };
  researchers: CompressedFindings[];
  assessment: { complete: boolean; additionalSubtopics: string[] };
  sources: NumberedSource[];
};

export async function writeRun({
  state,
  report,
  runDir,
}: {
  state: RunState;
  report: string;
  runDir: string;
}): Promise<void> {
  await mkdir(runDir, { recursive: true });
  await Promise.all([
    writeFile(
      join(runDir, "state.json"),
      JSON.stringify(state, null, 2),
      "utf8",
    ),
    writeFile(join(runDir, "report.md"), report, "utf8"),
  ]);
}

export async function loadState(path: string): Promise<RunState> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`failed to read state.json at ${path}: ${message}`, {
      cause: err,
    });
  }
  try {
    return JSON.parse(raw) as RunState;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`state.json at ${path} is not valid JSON: ${message}`, {
      cause: err,
    });
  }
}
