import { describe, expect, it } from "vitest";
import { truncatePlan } from "./plan.ts";

describe("truncatePlan", () => {
  it("returns the input unchanged when sub-topic count is at or below the cap", () => {
    expect(truncatePlan(["a", "b", "c"], 4)).toEqual(["a", "b", "c"]);
    expect(truncatePlan(["a", "b", "c", "d"], 4)).toEqual(["a", "b", "c", "d"]);
  });

  it("drops overflow sub-topics from the tail when the cap is exceeded", () => {
    expect(truncatePlan(["a", "b", "c", "d", "e", "f"], 4)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("returns an empty list for an empty plan regardless of cap", () => {
    expect(truncatePlan([], 4)).toEqual([]);
  });
});
