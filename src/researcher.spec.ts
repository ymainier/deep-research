import { describe, expect, it } from "vitest";
import { createBudgetedSearch, harvestSources } from "./researcher.ts";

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

describe("harvestSources", () => {
  it("projects {url, title} from a single web_search tool result", () => {
    const toolResults = [
      {
        toolName: "web_search",
        output: {
          searchId: "abc",
          results: [
            { url: "https://a.example", title: "A", excerpt: "..." },
            { url: "https://b.example", title: "B", excerpt: "..." },
          ],
        },
      },
    ];
    expect(harvestSources(toolResults)).toEqual([
      { url: "https://a.example", title: "A" },
      { url: "https://b.example", title: "B" },
    ]);
  });

  it("flattens results across multiple web_search tool calls", () => {
    const toolResults = [
      {
        toolName: "web_search",
        output: {
          searchId: "1",
          results: [{ url: "https://a.example", title: "A", excerpt: "" }],
        },
      },
      {
        toolName: "web_search",
        output: {
          searchId: "2",
          results: [
            { url: "https://b.example", title: "B", excerpt: "" },
            { url: "https://c.example", title: "C", excerpt: "" },
          ],
        },
      },
    ];
    expect(harvestSources(toolResults)).toEqual([
      { url: "https://a.example", title: "A" },
      { url: "https://b.example", title: "B" },
      { url: "https://c.example", title: "C" },
    ]);
  });

  it("skips ParallelSearchError-shaped tool results that have no `results` field", () => {
    const toolResults = [
      {
        toolName: "web_search",
        output: { error: "rate_limit", message: "slow down", statusCode: 429 },
      },
      {
        toolName: "web_search",
        output: {
          searchId: "ok",
          results: [{ url: "https://a.example", title: "A", excerpt: "" }],
        },
      },
    ];
    expect(harvestSources(toolResults)).toEqual([
      { url: "https://a.example", title: "A" },
    ]);
  });

  it("ignores tool results that don't match the configured tool name", () => {
    const toolResults = [
      {
        toolName: "calculator",
        output: { results: [{ url: "https://nope.example", title: "X" }] },
      },
      {
        toolName: "web_search",
        output: {
          searchId: "ok",
          results: [{ url: "https://a.example", title: "A", excerpt: "" }],
        },
      },
    ];
    expect(harvestSources(toolResults)).toEqual([
      { url: "https://a.example", title: "A" },
    ]);
  });

  it("deduplicates within a single researcher when the same URL appears in multiple tool calls", () => {
    const toolResults = [
      {
        toolName: "web_search",
        output: {
          searchId: "1",
          results: [{ url: "https://a.example", title: "A", excerpt: "" }],
        },
      },
      {
        toolName: "web_search",
        output: {
          searchId: "2",
          results: [
            { url: "https://a.example", title: "A second look", excerpt: "" },
            { url: "https://b.example", title: "B", excerpt: "" },
          ],
        },
      },
    ];
    expect(harvestSources(toolResults)).toEqual([
      { url: "https://a.example", title: "A" },
      { url: "https://b.example", title: "B" },
    ]);
  });
});
