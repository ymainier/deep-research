import { describe, expect, it } from "vitest";
import { dedupeAndNumber, validateReport } from "./citations.ts";
import type { NumberedSource } from "./citations.ts";
import type { CompressedFindings } from "./pipeline.ts";

const findings = (
  sources: { url: string; title: string }[],
): CompressedFindings => ({ queries: [], findings: "", sources });

const numbered = (urls: string[]): NumberedSource[] =>
  urls.map((url, i) => ({ n: i + 1, url, title: url }));

describe("dedupeAndNumber", () => {
  it("returns an empty list when no researchers contributed sources", () => {
    expect(dedupeAndNumber([])).toEqual([]);
    expect(dedupeAndNumber([findings([])])).toEqual([]);
  });

  it("deduplicates by URL — first occurrence wins, later duplicates (even with different titles) are dropped", () => {
    expect(
      dedupeAndNumber([
        findings([{ url: "https://a.example", title: "A" }]),
        findings([
          { url: "https://b.example", title: "B" },
          { url: "https://a.example", title: "A (alternate title)" },
        ]),
      ]),
    ).toEqual([
      { n: 1, url: "https://a.example", title: "A" },
      { n: 2, url: "https://b.example", title: "B" },
    ]);
  });

  it("ignores case differences and trailing slashes when comparing URLs", () => {
    expect(
      dedupeAndNumber([
        findings([
          { url: "https://A.example/Path", title: "A" },
          { url: "https://a.example/path/", title: "A copy" },
          { url: "https://a.example/path", title: "A copy 2" },
        ]),
      ]),
    ).toEqual([{ n: 1, url: "https://A.example/Path", title: "A" }]);
  });

  it("numbers sources in researcher-then-occurrence order, starting at 1", () => {
    expect(
      dedupeAndNumber([
        findings([
          { url: "https://a.example", title: "A" },
          { url: "https://b.example", title: "B" },
        ]),
        findings([{ url: "https://c.example", title: "C" }]),
      ]),
    ).toEqual([
      { n: 1, url: "https://a.example", title: "A" },
      { n: 2, url: "https://b.example", title: "B" },
      { n: 3, url: "https://c.example", title: "C" },
    ]);
  });
});

describe("validateReport", () => {
  it("returns ok with empty problem lists when every numbered source is cited and every [N] resolves", () => {
    const sources = numbered(["https://a.example", "https://b.example"]);
    const report = "Foo [1] bar. Baz [2].";
    expect(validateReport(report, sources)).toEqual({
      ok: true,
      missingNumbers: [],
      unreferencedSources: [],
    });
  });

  it("flags numbers cited in the report that do not resolve to a numbered source", () => {
    const sources = numbered(["https://a.example", "https://b.example"]);
    const report = "Foo [1] [2] but also [5].";
    expect(validateReport(report, sources)).toEqual({
      ok: false,
      missingNumbers: [5],
      unreferencedSources: [],
    });
  });

  it("flags numbered sources that are never cited in the report", () => {
    const sources = numbered([
      "https://a.example",
      "https://b.example",
      "https://c.example",
    ]);
    const report = "Only [1] and [3].";
    expect(validateReport(report, sources)).toEqual({
      ok: false,
      missingNumbers: [],
      unreferencedSources: [2],
    });
  });

  it("flags every source as unreferenced when the report contains no citations", () => {
    const sources = numbered(["https://a.example", "https://b.example"]);
    const report = "A report with no citations at all.";
    expect(validateReport(report, sources)).toEqual({
      ok: false,
      missingNumbers: [],
      unreferencedSources: [1, 2],
    });
  });
});
