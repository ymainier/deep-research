import { describe, expect, it } from "vitest";
import { withSearchBudget } from "./researcher.ts";

describe("withSearchBudget", () => {
  it("forwards calls to the underlying executor while under the budget", async () => {
    const calls: string[] = [];
    const execute = withSearchBudget(async (q: string) => {
      calls.push(q);
      return { results: [`hit:${q}`] };
    }, 3);

    expect(await execute("a")).toEqual({ results: ["hit:a"] });
    expect(await execute("b")).toEqual({ results: ["hit:b"] });
    expect(await execute("c")).toEqual({ results: ["hit:c"] });
    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("returns a budget-exhausted error tool result once the cap is reached, without invoking the underlying executor", async () => {
    let underlyingCalls = 0;
    const execute = withSearchBudget(async (q: string) => {
      underlyingCalls++;
      return { results: [q] };
    }, 2);

    await execute("a");
    await execute("b");
    const overflow = await execute("c");

    expect(overflow).toEqual({ error: "search budget exhausted" });
    expect(underlyingCalls).toBe(2);
  });

  it("keeps returning the budget-exhausted error on every subsequent call", async () => {
    const execute = withSearchBudget(async () => ({ ok: true }), 1);
    await execute("a");
    expect(await execute("b")).toEqual({ error: "search budget exhausted" });
    expect(await execute("c")).toEqual({ error: "search budget exhausted" });
  });
});
