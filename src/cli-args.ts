import { parseArgs } from "node:util";

export type CliArgs = {
  question: string | undefined;
  maxParallel: number;
  noClarify: boolean;
  fromState: string | undefined;
  outDir: string | undefined;
  debug: boolean;
};

const DEFAULT_MAX_PARALLEL = 4;

export function parseCliArgs(argv: string[]): CliArgs {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      "max-parallel": { type: "string" },
      "no-clarify": { type: "boolean", default: false },
      "from-state": { type: "string" },
      "out-dir": { type: "string" },
      debug: { type: "boolean", default: false },
    },
    allowPositionals: true,
  });
  const raw = positionals[0]?.trim();
  return {
    question: raw ? raw : undefined,
    maxParallel: parseMaxParallel(values["max-parallel"]),
    noClarify: values["no-clarify"] === true,
    fromState: values["from-state"],
    outDir: values["out-dir"],
    debug: values.debug === true,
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
