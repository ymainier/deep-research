import { describe, expect, it } from "vitest";
import type { CompressedFindings } from "./pipeline.ts";
import { isTokenLimitError, truncateFindings } from "./writer.ts";

const f = (findings: string): CompressedFindings => ({
  queries: ["q"],
  findings,
  sources: [{ url: "https://x", title: "x" }],
});

describe("truncateFindings", () => {
  it("slices each researcher's findings to ~ratio of its original length, character-based", () => {
    const result = truncateFindings(
      [f("a".repeat(100)), f("b".repeat(40))],
      0.5,
    );
    expect(result.map((r) => r.findings.length)).toEqual([50, 20]);
  });

  it("preserves queries and sources unchanged", () => {
    const input: CompressedFindings = {
      queries: ["one", "two"],
      findings: "x".repeat(20),
      sources: [
        { url: "https://a.example", title: "A" },
        { url: "https://b.example", title: "B" },
      ],
    };
    const result = truncateFindings([input], 0.5);
    expect(result).toHaveLength(1);
    expect(result[0]?.queries).toEqual(["one", "two"]);
    expect(result[0]?.sources).toEqual(input.sources);
  });

  it("returns an empty list for an empty input", () => {
    expect(truncateFindings([], 0.5)).toEqual([]);
  });
});

describe("isTokenLimitError", () => {
  it("recognises errors whose message mentions exceeding the context length", () => {
    expect(
      isTokenLimitError(
        new Error("prompt is too long for the model's context window"),
      ),
    ).toBe(true);
    expect(
      isTokenLimitError(
        new Error("input tokens exceed maximum context length of 200000"),
      ),
    ).toBe(true);
  });

  it("recognises errors whose finishReason is 'length'", () => {
    expect(isTokenLimitError({ finishReason: "length" })).toBe(true);
  });

  it("recognises AI SDK length-style error names", () => {
    const err = new Error("output truncated");
    err.name = "AI_LengthError";
    expect(isTokenLimitError(err)).toBe(true);
  });

  it("rejects unrelated errors", () => {
    expect(isTokenLimitError(new Error("rate limited"))).toBe(false);
    expect(isTokenLimitError(new Error("network down"))).toBe(false);
    expect(isTokenLimitError(undefined)).toBe(false);
    expect(isTokenLimitError(null)).toBe(false);
  });
});
