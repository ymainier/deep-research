#!/usr/bin/env node
import { isAbsolute, join } from "node:path";
import * as readline from "node:readline/promises";
import { parseCliArgs } from "./cli-args.ts";
import { runClarification } from "./clarify.ts";
import { loadConfig } from "./config.ts";
import { loadState, writeRun } from "./persistence.ts";
import { runResearch, runWriterOnly } from "./pipeline.ts";
import { createProgressRenderer } from "./progress.ts";
import { formatTimestamp } from "./timestamp.ts";

const USAGE =
  'usage: pnpm research "<question>" [--max-parallel <n>] [--no-clarify] [--out-dir <path>] [--from-state <path>]';

async function readQuestionFromStdin(): Promise<string | null> {
  if (process.stdin.isTTY) return null;
  let buf = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) buf += chunk;
  const trimmed = buf.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveOutDir(outDir: string | undefined): string {
  const base = outDir ?? "reports";
  return isAbsolute(base) ? base : join(process.cwd(), base);
}

async function main(): Promise<void> {
  let parsed;
  try {
    parsed = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    process.exit(1);
  }
  const { maxParallel, noClarify, fromState, outDir } = parsed;

  try {
    process.loadEnvFile();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  let config;
  try {
    config = loadConfig(process.env);
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    process.exit(1);
  }
  process.env.AI_GATEWAY_API_KEY = config.gatewayApiKey;

  const baseOutDir = resolveOutDir(outDir);
  const renderer = createProgressRenderer(process.stderr);
  const onChunk = (chunk: string): void => {
    process.stdout.write(chunk);
  };

  // --from-state: skip clarify/research, run only the writer over the
  // saved state. Useful for iterating on the writer prompt cheaply.
  if (fromState) {
    let state;
    try {
      state = await loadState(fromState);
    } catch (err) {
      process.stderr.write(`${(err as Error).message}\n`);
      process.exit(1);
    }
    const report = await runWriterOnly({
      state,
      model: config.researchModel,
      renderer,
      onChunk,
    });
    renderer.close();
    const runDir = join(baseOutDir, formatTimestamp(new Date()));
    await writeRun({ state, report, runDir });
    process.stderr.write(`\nreport written to ${join(runDir, "report.md")}\n`);
    return;
  }

  let question = parsed.question;
  if (!question) {
    const fromStdin = await readQuestionFromStdin();
    if (!fromStdin) {
      process.stderr.write(`${USAGE}\n`);
      process.exit(1);
    }
    question = fromStdin;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  const promptUser = async (
    clarifyingQuestion: string,
  ): Promise<string | null> => {
    try {
      const answer = await rl.question(`${clarifyingQuestion}\n> `);
      const trimmed = answer.trim();
      return trimmed.length > 0 ? trimmed : null;
    } catch {
      return null;
    }
  };

  let outcome;
  try {
    outcome = await runClarification({
      question,
      model: config.researchModel,
      noClarify,
      promptUser,
    });
  } finally {
    rl.close();
  }

  if (outcome.kind === "cancelled") {
    process.stderr.write("cancelled, no report written\n");
    process.exit(2);
  }

  const { state, report } = await runResearch({
    question,
    messages: outcome.messages,
    model: config.researchModel,
    maxParallel,
    renderer,
    onChunk,
  });
  renderer.close();

  const runDir = join(baseOutDir, formatTimestamp(new Date()));
  await writeRun({ state, report, runDir });
  process.stderr.write(`\nreport written to ${join(runDir, "report.md")}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${(err as Error).stack ?? String(err)}\n`);
  process.exit(1);
});
