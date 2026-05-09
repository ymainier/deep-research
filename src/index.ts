#!/usr/bin/env node
import { join } from "node:path";
import * as readline from "node:readline/promises";
import { parseCliArgs } from "./cli-args.ts";
import { runClarification } from "./clarify.ts";
import { loadConfig } from "./config.ts";
import { writeReport } from "./persistence.ts";
import { runResearch } from "./pipeline.ts";
import { formatTimestamp } from "./timestamp.ts";

const USAGE =
  'usage: pnpm research "<question>" [--max-parallel <n>] [--no-clarify]';

async function readQuestionFromStdin(): Promise<string | null> {
  if (process.stdin.isTTY) return null;
  let buf = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) buf += chunk;
  const trimmed = buf.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function main(): Promise<void> {
  let parsed;
  try {
    parsed = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    process.exit(1);
  }
  const { maxParallel, noClarify } = parsed;

  let question = parsed.question;
  if (!question) {
    const fromStdin = await readQuestionFromStdin();
    if (!fromStdin) {
      process.stderr.write(`${USAGE}\n`);
      process.exit(1);
    }
    question = fromStdin;
  }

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

  const text = await runResearch({
    messages: outcome.messages,
    model: config.researchModel,
    maxParallel,
  });

  const runDir = join(process.cwd(), "reports", formatTimestamp(new Date()));
  const path = await writeReport(runDir, text);
  process.stderr.write(`report written to ${path}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${(err as Error).stack ?? String(err)}\n`);
  process.exit(1);
});
