import { describe, expect, it } from "vitest";
import { createBudgetedSearch } from "./researcher.ts";

describe("createBudgetedSearch", () => {
  it("forwards calls to the underlying client unchanged while under the budget", async () => {
    const calls: string[] = [];
    const search = createBudgetedSearch({
      client: async (q: string) => {
        calls.push(q);
        return { results: [`hit:${q}`] };
      },
      maxSearches: 3,
    });

    expect(await search("a")).toEqual({ results: ["hit:a"] });
    expect(await search("b")).toEqual({ results: ["hit:b"] });
    expect(await search("c")).toEqual({ results: ["hit:c"] });
    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("converts a thrown error from the client into a tool-result error so the model can recover", async () => {
    const search = createBudgetedSearch({
      client: async () => {
        throw new Error("network down");
      },
      maxSearches: 5,
    });

    expect(await search("anything")).toEqual({
      error: "search failed: network down",
    });
  });

  it("treats a rejected promise from the client the same as a thrown error", async () => {
    const search = createBudgetedSearch({
      client: () => Promise.reject(new Error("timeout")),
      maxSearches: 5,
    });

    expect(await search("anything")).toEqual({
      error: "search failed: timeout",
    });
  });

  it("returns a budget-exhausted error tool result once the cap is reached, without invoking the client", async () => {
    let underlyingCalls = 0;
    const search = createBudgetedSearch({
      client: async (q: string) => {
        underlyingCalls++;
        return { results: [q] };
      },
      maxSearches: 2,
    });

    await search("a");
    await search("b");
    expect(await search("c")).toEqual({ error: "search budget exhausted" });
    expect(await search("d")).toEqual({ error: "search budget exhausted" });
    expect(underlyingCalls).toBe(2);
  });
});
