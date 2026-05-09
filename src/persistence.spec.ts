import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadState, writeRun } from "./persistence.ts";
import type { RunState } from "./persistence.ts";

const sampleState: RunState = {
  question: "Compare A and B",
  brief: "A precise brief comparing A and B in 2026.",
  plan: { subtopics: ["A's strengths", "B's strengths"] },
  researchers: [
    {
      queries: ["a strengths"],
      findings: "A is fast.",
      sources: [{ url: "https://a.example", title: "A" }],
    },
    {
      queries: ["b strengths"],
      findings: "B is reliable.",
      sources: [{ url: "https://b.example", title: "B" }],
    },
  ],
  assessment: { complete: true, additionalSubtopics: [] },
  sources: [
    { n: 1, url: "https://a.example", title: "A" },
    { n: 2, url: "https://b.example", title: "B" },
  ],
};

describe("writeRun + loadState", () => {
  let workspace: string;

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), "deep-research-test-"));
  });

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  it("writes state.json and report.md under the run directory", async () => {
    const runDir = join(workspace, "2026-05-09T07-08-09");
    await writeRun({ state: sampleState, report: "# Hello", runDir });

    expect(readFileSync(join(runDir, "report.md"), "utf8")).toBe("# Hello");
    const json = readFileSync(join(runDir, "state.json"), "utf8");
    expect(JSON.parse(json)).toEqual(sampleState);
  });

  it("round-trips: writeRun then loadState returns the same RunState", async () => {
    const runDir = join(workspace, "2026-05-09T07-08-09");
    await writeRun({ state: sampleState, report: "# Hello", runDir });
    const loaded = await loadState(join(runDir, "state.json"));
    expect(loaded).toEqual(sampleState);
  });

  it("loadState rejects with a clear error when the file does not exist", async () => {
    await expect(
      loadState(join(workspace, "no-such-file.json")),
    ).rejects.toThrow(/state\.json/i);
  });

  it("loadState rejects with a clear error when the file is not valid JSON", async () => {
    const path = join(workspace, "broken.json");
    writeFileSync(path, "{not valid json", "utf8");
    await expect(loadState(path)).rejects.toThrow(/state\.json/i);
  });
});
