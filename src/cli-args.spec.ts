import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./cli-args.ts";

describe("parseCliArgs", () => {
  it("returns the positional question", () => {
    expect(parseCliArgs(["What is X?"])).toEqual({ question: "What is X?" });
  });

  it("throws a usage error when no positional argument is given", () => {
    expect(() => parseCliArgs([])).toThrowError(/usage/i);
  });

  it("throws a usage error when the question is empty", () => {
    expect(() => parseCliArgs(["   "])).toThrowError(/usage/i);
  });
});
