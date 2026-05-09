import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./cli-args.ts";

describe("parseCliArgs", () => {
  it("returns the positional question with default flags", () => {
    expect(parseCliArgs(["What is X?"])).toEqual({
      question: "What is X?",
      maxParallel: 4,
      noClarify: false,
      debug: false,
    });
  });

  it("returns question: undefined when no positional argument is given (caller falls back to stdin)", () => {
    expect(parseCliArgs([])).toEqual({
      question: undefined,
      maxParallel: 4,
      noClarify: false,
      debug: false,
    });
  });

  it("treats a whitespace-only positional as no question", () => {
    expect(parseCliArgs(["   "])).toEqual({
      question: undefined,
      maxParallel: 4,
      noClarify: false,
      debug: false,
    });
  });

  it("--no-clarify sets noClarify: true", () => {
    expect(parseCliArgs(["What is X?", "--no-clarify"])).toEqual({
      question: "What is X?",
      maxParallel: 4,
      noClarify: true,
      debug: false,
    });
  });

  it("--max-parallel <n> overrides the default", () => {
    expect(parseCliArgs(["What is X?", "--max-parallel", "8"])).toEqual({
      question: "What is X?",
      maxParallel: 8,
      noClarify: false,
      debug: false,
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

  it("--from-state <path> exposes the path to the caller", () => {
    expect(parseCliArgs(["--from-state", "/tmp/run/state.json"])).toMatchObject(
      { fromState: "/tmp/run/state.json" },
    );
  });

  it("--out-dir <path> exposes the path to the caller", () => {
    expect(
      parseCliArgs(["What is X?", "--out-dir", "/tmp/runs"]),
    ).toMatchObject({ outDir: "/tmp/runs" });
  });

  it("does not require a positional question when --from-state is given", () => {
    expect(() =>
      parseCliArgs(["--from-state", "/tmp/state.json"]),
    ).not.toThrow();
  });

  it("--debug sets debug: true (default false)", () => {
    expect(parseCliArgs(["What is X?"])).toMatchObject({ debug: false });
    expect(parseCliArgs(["What is X?", "--debug"])).toMatchObject({
      debug: true,
    });
  });
});
