import type { CompressedFindings } from "./pipeline.ts";

export function truncateFindings(
  researchers: readonly CompressedFindings[],
  ratio: number,
): CompressedFindings[] {
  return researchers.map((r) => ({
    ...r,
    findings: r.findings.slice(0, Math.floor(r.findings.length * ratio)),
  }));
}

export function isTokenLimitError(err: unknown): boolean {
  if (err === null || err === undefined) return false;

  if (typeof err === "object") {
    const obj = err as {
      name?: string;
      message?: string;
      finishReason?: string;
    };

    if (obj.finishReason === "length") return true;

    if (
      typeof obj.name === "string" &&
      /length|context|token/i.test(obj.name)
    ) {
      return true;
    }

    if (typeof obj.message === "string") {
      return matchesTokenLimitMessage(obj.message);
    }
  }

  return false;
}

function matchesTokenLimitMessage(message: string): boolean {
  const subject = /token|context|length|prompt|input|output/i;
  const verdict = /exceed|too (?:long|big|much|large)|maximum|limit|truncat/i;
  return subject.test(message) && verdict.test(message);
}
