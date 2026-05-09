#!/usr/bin/env node
import { join } from "node:path";
import { gateway } from "@ai-sdk/gateway";
import { generateText } from "ai";
import { parseCliArgs } from "./cli-args.ts";
import { loadConfig } from "./config.ts";
import { writeReport } from "./persistence.ts";
import { formatTimestamp } from "./timestamp.ts";

async function main(): Promise<void> {
  let question: string;
  try {
    ({ question } = parseCliArgs(process.argv.slice(2)));
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n`);
    process.exit(1);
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

  const { text } = await generateText({
    model: config.researchModel,
    prompt: question,
    tools: { web_search: gateway.tools.parallelSearch({ mode: "agentic" }) },
  });

  const runDir = join(process.cwd(), "reports", formatTimestamp(new Date()));
  const path = await writeReport(runDir, text);
  process.stderr.write(`report written to ${path}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${(err as Error).stack ?? String(err)}\n`);
  process.exit(1);
});
