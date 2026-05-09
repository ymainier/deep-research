import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeReport } from "./persistence.ts";

describe("writeReport", () => {
  let workspace: string;

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), "deep-research-test-"));
  });

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  it("creates the run directory and writes report.md with the given content", async () => {
    const runDir = join(workspace, "reports", "2026-05-09T07-08-09");
    const path = await writeReport(runDir, "# Hello");
    expect(path).toBe(join(runDir, "report.md"));
    expect(readFileSync(path, "utf8")).toBe("# Hello");
  });
});
