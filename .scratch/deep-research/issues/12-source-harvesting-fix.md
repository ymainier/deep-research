# Source harvesting from search tool results

Status: needs-info

## Comments

- 2026-05-09: First fix landed (harvestSources from result.toolResults), tests green. User reports a real run still shows no citations / empty sources. Re-open and investigate. Next debugging step (cheap once #08 lands): inspect state.json to see whether harvested sources are reaching CompressedFindings. Possible causes to explore: `result.toolResults` empty for provider-executed parallelSearch; tool name mismatch (gateway may report something other than "web_search" for the typed result); sources reaching compressed.sources but writer ignoring the available-sources block.

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Fix the empty-sources bug observed in the first real `pnpm research` run: every researcher's `CompressedFindings.sources` came back as `[]`, the writer was handed an empty "Available sources" block, and the report shipped without a single `[N]` citation and a `*(No sources were provided for this report.)*` Sources section.

**Root cause.** `gateway.tools.parallelSearch({ mode: 'agentic' })` is provider-executed — the gateway runs the search server-side. The structured `ParallelSearchResult[]` (every entry has `url` and `title`) is available on the AI SDK's `result.toolResults` after `generateText`, but it is not reliably echoed into the message history we feed `generateObject` for compression. We were asking the model to extract URLs from a transcript that doesn't always contain them, so it correctly produced `sources: []`.

**Fix.** Harvest sources in code from `result.toolResults` and use that array as ground truth, instead of trusting the compression model to extract them. The compression call keeps ownership of `findings` (lossless markdown rewrite) and `queries`; `sources` becomes a deterministic post-processing step.

Concrete shape:

```ts
// pure function, lives in src/researcher.ts (or a new src/search-results.ts)
function harvestSources(
  toolResults: GenerateTextResult<...>['toolResults'],
  toolName: string = 'web_search',
): { url: string; title: string }[];
```

The function:

- Filters `toolResults` to entries whose `toolName` matches.
- For each, narrows the typed output to the `ParallelSearchResponse` shape (skip `ParallelSearchError` results — those don't have URLs).
- Flattens `output.results` and projects `{ url, title }`.
- Deduplicates within the researcher (the cross-researcher dedup still happens in `dedupeAndNumber`).

Researcher loop change:

```ts
const result = await generateText({...});
const harvested = harvestSources(result.toolResults);

const compressed = await generateObject({
  // schema unchanged; "sources" still in the contract for backward compat
  // but we override it below.
});
return { ...compressed.object, sources: harvested };
```

Compression schema and prompt are unchanged — the model can still propose `sources` if it likes, we just ignore that field. (We could narrow the schema later, but a no-op field is harmless and avoids prompt churn this round.)

## Acceptance criteria

- [ ] `harvestSources` is a pure function: input `toolResults`, output `{url, title}[]`. Unit-tested.
- [ ] Tests cover: success path with multiple search results, multiple tool calls (sources flattened across calls), tool result with the `ParallelSearchError` shape (skipped), tool result for a non-matching tool name (skipped), within-researcher URL deduplication.
- [ ] After the fix, a real run produces a report with at least some `[N]` citations and a `## Sources` section listing the harvested URLs.
- [ ] Compression call still runs; `findings` and `queries` come from the model, `sources` from the harvester.
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass.

## Blocked by

- #03 (structured-output compression) — defines the `CompressedFindings` shape we're patching.
- #05 (parallel researchers) — the wrapper / loop this slot lives in.
