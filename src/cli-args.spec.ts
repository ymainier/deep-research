import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./cli-args.ts";

describe("parseCliArgs", () => {
  it("returns the positional question with the default maxParallel of 4", () => {
    expect(parseCliArgs(["What is X?"])).toEqual({
      question: "What is X?",
      maxParallel: 4,
    });
  });

  it("throws a usage error when no positional argument is given", () => {
    expect(() => parseCliArgs([])).toThrowError(/usage/i);
  });

  it("throws a usage error when the question is empty", () => {
    expect(() => parseCliArgs(["   "])).toThrowError(/usage/i);
  });

  it("--max-parallel <n> overrides the default", () => {
    expect(parseCliArgs(["What is X?", "--max-parallel", "8"])).toEqual({
      question: "What is X?",
      maxParallel: 8,
    });
  });

  it("rejects a non-integer --max-parallel value", () => {
    expect(() =>
      parseCliArgs(["What is X?", "--max-parallel", "abc"]),
    ).toThrowError(/max-parallel/);
    expect(() =>
      parseCliArgs(["What is X?", "--max-parallel", "2.5"]),
    ).toThrowError(/max-parallel/);
  });

  it("rejects --max-parallel values below 1", () => {
    expect(() =>
      parseCliArgs(["What is X?", "--max-parallel", "0"]),
    ).toThrowError(/max-parallel/);
    expect(() =>
      parseCliArgs(["What is X?", "--max-parallel", "-3"]),
    ).toThrowError(/max-parallel/);
  });

  it("rejects --max-parallel values above the sane upper bound (32)", () => {
    expect(() =>
      parseCliArgs(["What is X?", "--max-parallel", "33"]),
    ).toThrowError(/max-parallel/);
  });
});
