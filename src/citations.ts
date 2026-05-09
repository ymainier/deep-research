import type { CompressedFindings } from "./pipeline.ts";

export type NumberedSource = { n: number; url: string; title: string };

export type ValidationResult = {
  ok: boolean;
  missingNumbers: number[];
  unreferencedSources: number[];
};

const CITATION_PATTERN = /\[(\d+)\]/g;

export function validateReport(
  reportText: string,
  sources: NumberedSource[],
): ValidationResult {
  const cited = new Set<number>();
  for (const match of reportText.matchAll(CITATION_PATTERN)) {
    cited.add(Number(match[1]));
  }
  const validNumbers = new Set(sources.map((s) => s.n));

  const missingNumbers = [...cited]
    .filter((n) => !validNumbers.has(n))
    .sort((a, b) => a - b);
  const unreferencedSources = sources
    .map((s) => s.n)
    .filter((n) => !cited.has(n))
    .sort((a, b) => a - b);

  return {
    ok: missingNumbers.length === 0 && unreferencedSources.length === 0,
    missingNumbers,
    unreferencedSources,
  };
}

function normalizeUrl(url: string): string {
  const lower = url.toLowerCase();
  return lower.endsWith("/") ? lower.slice(0, -1) : lower;
}

export function dedupeAndNumber(
  researchers: CompressedFindings[],
): NumberedSource[] {
  const numbered: NumberedSource[] = [];
  const seen = new Set<string>();
  for (const researcher of researchers) {
    for (const source of researcher.sources) {
      const key = normalizeUrl(source.url);
      if (seen.has(key)) continue;
      seen.add(key);
      numbered.push({
        n: numbered.length + 1,
        url: source.url,
        title: source.title,
      });
    }
  }
  return numbered;
}
