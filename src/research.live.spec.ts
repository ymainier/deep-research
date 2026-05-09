import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";
import { writeRun } from "./persistence.ts";
import type { RunState } from "./persistence.ts";
import { runResearch } from "./pipeline.ts";

// Live smoke test. Gated on RUN_LIVE=1 so it never runs in CI or
// `pnpm test`. Exercises the full pipeline against real APIs and
// asserts only on artefact shape — never on report content (would
// be flaky against any prompt change).
//
// Run with: RUN_LIVE=1 AI_GATEWAY_API_KEY=... pnpm test:live

const enabled = process.env.RUN_LIVE === "1";

describe.skipIf(!enabled)("research live smoke", () => {
  let workspace: string;
  let runDir: string;

  beforeAll(() => {
    workspace = mkdtempSync(join(tmpdir(), "deep-research-live-"));
    runDir = join(workspace, "run");
    try {
      process.loadEnvFile();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  });

  afterAll(() => {
    rmSync(workspace, { recursive: true, force: true });
  });

  it(
    "produces a non-trivial report.md and a state.json with at least 3 sources",
    // The live pipeline does brief + plan + 4 researchers (each up to 8
    // ReAct steps) + assess + writer. 5 minutes is generous but not
    // unreasonable on a slow network.
    { timeout: 5 * 60 * 1000 },
    async () => {
      const config = loadConfig(process.env);
      process.env.AI_GATEWAY_API_KEY = config.gatewayApiKey;

      const question = "Compare Vitest and Jest for a TypeScript project";
      const { state, report } = await runResearch({
        question,
        messages: [{ role: "user", content: question }],
        model: config.researchModel,
      });

      await writeRun({ state, report, runDir });

      const reportPath = join(runDir, "report.md");
      const statePath = join(runDir, "state.json");

      const reportStat = statSync(reportPath);
      expect(reportStat.size).toBeGreaterThan(2 * 1024);

      const persisted = JSON.parse(readFileSync(statePath, "utf8")) as RunState;
      expect(persisted.sources.length).toBeGreaterThanOrEqual(3);
    },
  );
});
