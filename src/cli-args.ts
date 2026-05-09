import { parseArgs } from "node:util";

export type CliArgs = {
  question: string;
  maxParallel: number;
};

const USAGE = 'usage: pnpm research "<question>" [--max-parallel <n>]';
const DEFAULT_MAX_PARALLEL = 4;

export function parseCliArgs(argv: string[]): CliArgs {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      "max-parallel": { type: "string" },
    },
    allowPositionals: true,
  });
  const question = positionals[0]?.trim();
  if (!question) {
    throw new Error(USAGE);
  }
  return {
    question,
    maxParallel: parseMaxParallel(values["max-parallel"]),
  };
}

function parseMaxParallel(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_MAX_PARALLEL;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new Error(
      `--max-parallel must be a positive integer between 1 and 32 (got ${JSON.stringify(raw)})`,
    );
  }
  const n = Number(raw);
  if (n > 32) {
    throw new Error(
      `--max-parallel must be a positive integer between 1 and 32 (got ${n})`,
    );
  }
  return n;
}
