import { parseArgs } from "node:util";

export type CliArgs = {
  question: string;
};

const USAGE = 'usage: pnpm research "<question>"';

export function parseCliArgs(argv: string[]): CliArgs {
  const { positionals } = parseArgs({
    args: argv,
    options: {},
    allowPositionals: true,
  });
  const question = positionals[0]?.trim();
  if (!question) {
    throw new Error(USAGE);
  }
  return { question };
}
