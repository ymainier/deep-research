# Parallel researchers + per-search try/catch

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Parallelize the researcher loop and harden the search tool.

Three changes:

1. **Parallel dispatch** — the sequential `for` loop over **Sub-topics** becomes a `Promise.all`. Each **Researcher** runs concurrently up to `maxConcurrentResearchers`. Plan output is sliced to that cap before dispatch.
2. **`--max-parallel <n>` CLI flag** — overrides the default of `4`. Wired through `node:util.parseArgs`.
3. **Search-tool wrapper hardening** — wrap the call into `gateway.tools.parallelSearch({ mode: 'agentic' })` so that any thrown error or rejected promise becomes a `{ error: "search failed: <message>" }` tool result delivered to the model. The model can then retry with a different query or move on. **Never let a single search throw out of the researcher loop.** The budget-exhausted error from #02 lives in the same wrapper.

The wrapper exposes a small synchronous factory function whose interface is testable in isolation by injecting a fake Parallel client. Per the PRD's testing decisions, that wrapper is one of the unit-tested modules: success path returns results unchanged; thrown error becomes a tool-result error; rejected promise becomes a tool-result error.

## Acceptance criteria

- [ ] Researchers run concurrently up to `maxConcurrentResearchers` (4 by default), verifiable by overlapping start/end timestamps in `--debug` traces (when that lands) or by a wall-clock comparison against the sequential baseline
- [ ] `--max-parallel <n>` overrides the default; invalid values (non-integer, ≤0, > some sane upper bound like 32) exit non-zero with a clear error
- [ ] If the planner returns more sub-topics than `maxConcurrentResearchers`, the excess are dropped (not queued for a second batch — that's the gap-fill round in #07)
- [ ] A search call that throws an exception or rejects results in the model receiving a `{ error: "..." }` tool result and the loop continuing
- [ ] One researcher throwing an unhandled exception does NOT abort the other parallel researchers — the failure is isolated and logged to stderr
- [ ] Search-tool wrapper has unit tests for: success passthrough, thrown error → tool result, rejected promise → tool result, search-budget-exhausted case
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #03 (structured-output compression)
