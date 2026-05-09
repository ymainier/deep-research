# Deep Research CLI

Status: ready-for-agent

## Problem Statement

A user has a research-shaped question — "compare X vs Y", "what are the top N approaches to Z", "is claim C true?" — that takes hours of manual web searching, reading, and synthesis to answer well. Existing chatbot interfaces either give shallow single-pass answers or hide the research process behind a black box that can't be inspected, re-run cheaply, or piped into other tools. The user wants a local, scriptable tool that produces a cited Markdown report from a one-line question, with predictable cost and runtime.

## Solution

A command-line tool, `pnpm research "<question>"`, that runs an LLM-orchestrated research pipeline locally and writes a cited Markdown **Report** to disk. The tool decomposes the user's **Question** into a precise **Brief**, optionally asking one **Clarification** question to disambiguate, then dispatches up to four parallel **Researchers** that each investigate a **Sub-topic** using web search. Their **Compressed findings** are then assessed once for gaps, optionally researched further, and finally synthesised into a single Markdown **Report** with numbered citations. Each **Run** is persisted under `./reports/{timestamp}/` as `state.json` plus `report.md`, supporting cheap re-runs of just the writer step via `--from-state`.

The CLI streams phase markers and per-researcher progress to stderr, and streams the final report tokens to stdout — composing cleanly with shell pipelines. It defaults to Anthropic models via the Vercel AI Gateway, using Parallel Search (`gateway.tools.parallelSearch({ mode: 'agentic' })`) as the search backend.

## User Stories

1. As a developer, I want to run `pnpm research "<question>"` from my terminal and receive a cited Markdown report, so that I can offload research-shaped questions without context-switching to a browser.
2. As a developer, I want the tool to ask me a single clarifying question when my **Question** is ambiguous, so that I don't waste minutes and tokens on a misunderstood research target.
3. As a developer running the tool in a script or eval, I want to pass `--no-clarify` so that the run never blocks on stdin.
4. As a developer, I want the tool to read my question from stdin when no positional argument is given, so that I can pipe it from another command.
5. As a developer, I want the final **Report** streamed to stdout while status updates go to stderr, so that `pnpm research "..." > out.md` writes only the report and I can still see progress in the terminal.
6. As a developer, I want every **Run** persisted under `./reports/{timestamp}/` with both `state.json` and `report.md`, so that I can revisit, diff, or share previous research without re-running it.
7. As a developer iterating on the writer prompt, I want `--from-state <path>` to re-run only the report-writing step over saved **Compressed findings**, so that I don't re-pay for the research phase.
8. As a developer, I want to see one updating status line per active **Researcher** showing its current search count against the budget, so that I can tell whether work is progressing or stuck.
9. As a developer running into a non-TTY environment (CI, redirected output), I want the progress renderer to fall back to plain log lines, so that output stays readable in logs.
10. As a developer, I want a hard cap on parallel **Researchers** (default 4) overridable via `--max-parallel`, so that I can dial concurrency to my rate-limit budget.
11. As a developer, I want each **Researcher**'s search count hard-capped at 5, so that a poorly-scoped **Sub-topic** can't burn unlimited search credits.
12. As a developer, I want each **Researcher**'s ReAct iterations hard-capped at 8, so that a model that keeps reflecting without searching is forced to terminate.
13. As a developer, I want at most two rounds of research per **Run** (initial **Plan** + one optional **Gap-fill round**), so that the tool's wall-clock is predictable.
14. As a developer, I want the tool to dedupe **Sources** across all **Researchers** and assign stable numbered citations, so that the **Report** has clean `[1]`, `[2]`, ... references with no duplicates.
15. As a developer, I want a cheap post-validation pass that checks every `[N]` in the **Report** resolves to a numbered **Source** and every numbered **Source** is referenced at least once, so that obvious citation breakage doesn't ship silently.
16. As a developer, when citation post-validation fails, I want a stderr warning and the **Report** still written, so that I see imperfections without paying for a re-write.
17. As a developer, I want the tool to use the cheaper compression-tier model (`claude-haiku-4.5`) overridable via env, so that I can balance cost across model tiers.
18. As a developer, I want both the research-tier and compression-tier model IDs configurable via environment variables, so that I can swap providers or model versions without editing source.
19. As a developer, when a single web-search call fails, I want only that call to fail (the **Researcher** continues) so that one flaky network event doesn't abort an entire batch.
20. As a developer, when a **Researcher** fails entirely, I want the **Run** to continue with the remaining **Researchers** as long as at least one succeeded, so that a partial **Report** is still produced.
21. As a developer, when _all_ **Researchers** fail, I want the **Run** to exit with a non-zero code and a clear stderr message, so that I'm not handed an empty or hallucinated report.
22. As a developer, when the final-report call hits a token limit, I want one automatic retry with truncated **Compressed findings**, so that occasional overflow doesn't kill an otherwise-complete **Run**.
23. As a developer who pressed Ctrl-C or sent EOF at the **Clarification** prompt, I want a clean exit with code 2 and "cancelled, no report written", so that aborting is unambiguous.
24. As a developer, I want exit codes `0` (report written), `1` (unrecoverable error), `2` (cancelled at clarification), so that scripts can branch on outcome.
25. As a developer, I want `--debug` to write a `trace.jsonl` alongside the report, so that I can inspect tool calls and model interactions after the fact.
26. As a developer, I want `--out-dir <path>` to override the default `./reports/`, so that I can isolate runs in scratch directories.
27. As a developer, I want the tool to match the **Report**'s output language to the input language of the **Question**, so that a French question doesn't produce an English report.
28. As a developer, I want **Compressed findings** to be a lossless cleanup of the researcher's transcript (every relevant fact preserved, just reformatted), so that the writer has all the evidence it needs.
29. As a developer, I want a single canned live smoke test runnable via `RUN_LIVE=1 pnpm test:live`, so that I can verify the full pipeline end-to-end without committing API keys to CI.
30. As a developer, I want `pnpm test` (no live calls) to remain fast and deterministic, so that CI stays green and cheap.
31. As a developer, I want the **Researcher** loop to expose tool-call errors back to the model as tool results (not thrown exceptions), so that the model can adapt and continue.
32. As a developer, I want the **Plan** decomposition to be a single one-shot call (not a model-driven loop), so that planning is bounded in cost and time.
33. As a developer, I want the **Gap-fill round** to be optional and triggered only when the assessor explicitly says findings are incomplete, so that simple questions don't pay for unnecessary follow-up research.

## Implementation Decisions

### Architectural shape

- Single-process Node CLI executed with `node --strip-types` (no build step). New `pnpm research` script replaces `pnpm dev`.
- Built on the **Vercel AI SDK** (`ai` package) with the **AI Gateway** as the default endpoint. See ADR-0001 for why we deviate from the LangGraph reference.
- The **supervisor** in the reference architecture is replaced by two one-shot `generateObject` calls: a planner and (optionally) a gap-fill assessor. See ADR-0002. Hard cap of two research rounds per **Run**.
- **No `think_tool`** — natural assistant text between tool calls is the reflection. Keeps prompts simpler.

### Modules

Flat-by-phase layout under `src/`. Each module has the contract below; file paths are illustrative (subject to change at implementation time).

- **CLI entrypoint** — parses CLI args via `node:util.parseArgs`, reads positional or stdin **Question**, dispatches phases in order, maps outcomes to exit codes (0 / 1 / 2). Handles `--from-state` to skip straight to the writer.
- **Clarify** — given a **Question**, calls a structured-output model that returns `{ needClarification: boolean, question?: string }`. If `needClarification` is true and `--no-clarify` was not passed, prompts the user via `node:readline/promises` and appends the answer to the message thread. Hard cap of 1 round.
- **Brief generation** — given the (optionally clarified) message thread, returns a **Brief** via `generateObject`.
- **Plan** — given a **Brief**, returns `{ subtopics: string[] }` via `generateObject`. Truncated to `maxConcurrentResearchers` (default 4); overflow is dropped, not slow-rolled.
- **Researcher loop** — given a **Sub-topic** and the **Brief**, runs a bounded ReAct loop using `generateText({ tools })` with the search tool. Steps capped at 8, search calls capped at 5. Final turn produces **Compressed findings** as `{ queries: string[], findings: string, sources: { url: string, title: string }[] }` via `generateObject`. Errors from a single search become tool results, not exceptions. Returns `null` on hard failure.
- **Search tool wrapper** — wraps `gateway.tools.parallelSearch({ mode: 'agentic' })` with a try/catch so the model sees `{ error: "..." }` instead of an aborted call.
- **Assess (gap-fill)** — given the **Brief** and `CompressedFindings[]`, returns `{ complete: boolean, additionalSubtopics: string[] }` via `generateObject`. Called at most once per **Run**.
- **Citations** — pure functions: `dedupeAndNumber(researchers: CompressedFindings[]) → NumberedSource[]` (key by URL); `validateReport(reportText: string, sources: NumberedSource[]) → { ok: boolean, missingNumbers: number[], unreferencedSources: number[] }`.
- **Report writer** — given the **Brief**, all **Compressed findings**, and the numbered **Source** list, calls `streamText` and concatenates tokens. On token-limit error, retries once with each researcher's `findings` truncated to ~50%.
- **Persistence** — `writeRun({ brief, plan, researchers, assessment, report, runDir })` writes `state.json` and `report.md`; `loadState(path) → RunState` reads them back. Optional `trace.jsonl` written by an event sink when `--debug` is set.
- **Progress renderer** — accepts events (`phaseStart`, `researcherUpdate`, `phaseEnd`, `warning`) and writes to stderr. TTY branch redraws status lines with cursor codes; non-TTY branch writes plain `[INFO]` lines. No external dependency.

### Models and search

- `RESEARCH_MODEL` env (default `anthropic/claude-sonnet-4.6`) — used for clarification, brief, plan, researcher loop, assess, final report.
- `COMPRESSION_MODEL` env (default `anthropic/claude-haiku-4.5`) — used for the `generateObject` compression call at the end of each researcher.
- Search backend is `gateway.tools.parallelSearch({ mode: 'agentic' })` only. No abstraction layer for alternative backends in v1; if needed later, swap directly. `AI_GATEWAY_API_KEY` required.

### Citation strategy

The writer is _not_ trusted to invent citation numbers. Before the writer runs, all **Sources** across all researchers are deduplicated by URL and assigned stable numbers. The writer prompt includes the numbered list and instructs the model to cite using only those numbers and to reproduce the same list at the end of the **Report**. After writing, a regex-based validator (no model call) checks structural integrity. Validation failures are warned on stderr but do not block the write or trigger a retry.

### CLI surface

```
deep-research "<question>" [options]

Options:
  --no-clarify              Skip the clarification turn
  --max-parallel <n>        Override default 4
  --from-state <path>       Re-run only the writer over saved state.json
  --debug                   Write trace.jsonl, log per-tool-call detail
  --out-dir <path>          Override ./reports/
```

Status lines go to stderr; final report streams to stdout _and_ is written to `report.md`.

### Failure handling

| Failure                           | Handling                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------ |
| One search call throws            | Caught inside the tool wrapper; returns `{ error }` to the model               |
| One **Researcher** fails entirely | Logged to stderr; that researcher contributes nothing; **Run** continues       |
| All **Researchers** fail          | Exit 1, no report written                                                      |
| Final-report token-limit overflow | One retry with `findings` truncated ~50%; on second failure, ship what we have |
| Rate-limit (429)                  | No explicit handling — relies on AI SDK / Gateway retries                      |
| Empty/EOF at clarification prompt | Exit 2, "cancelled, no report written"                                         |
| Citation validation fails         | Stderr warning; report still written                                           |

### Persistence shape

```
./reports/2026-05-09T14-22-03/
  state.json     # { question, brief, plan, researchers: CompressedFindings[], assessment, sources: NumberedSource[] }
  report.md      # the final report text
  trace.jsonl    # optional, only with --debug
```

`--from-state <path-to-state.json>` skips clarify/plan/research/assess and re-runs only the writer over the saved state; useful when iterating on the writer prompt.

### Prompts

Hybrid port from the LangChain reference (see `docs/deep-research-existing-implementation-with-langgraph.md`):

- **Verbatim port (intent unchanged):** clarification, brief generation, final-report writer (including the language-matching `CRITICAL` rule and structure-by-query-type guidance).
- **Rewritten:** planner (one-shot decomposition, no ReAct framing), researcher (no `think_tool` references, search-budget rules code-enforced AND prompt-reinforced, final turn framed as structured output), gap-fill assessor (new — no Python equivalent).
- **Removed:** standalone compression prompt — its intent ("lossless rewrite, not summary") moves into the schema description on the researcher's final `generateObject` call.

All prompts live as exported `const` strings in a single `prompts.ts`, each with a one-line comment naming the role that uses it.

### Domain glossary

`CONTEXT.md` defines the project vocabulary (Question, Clarification, Brief, Plan, Sub-topic, Researcher, Compressed findings, Source, Gap-fill round, Report, Run). All code, prompts, and PRD text use these terms consistently.

## Testing Decisions

A good test in this project asserts external behavior visible at the module's interface — never internal helper calls, prompt strings, or model-output shape. Pure functions are tested over their input/output contract. Modules with I/O are tested by capturing the I/O surface (stream output, tmp filesystem) rather than by mocking dependencies.

We deliberately do **not** unit-test the model-driven phases (clarify, brief, plan, researcher loop, assess, writer) with mocked AI SDK responses. Stubbing `generateText` / `generateObject` to canned outputs validates orchestration plumbing that has very little branching and entirely fails to catch the real risk surface — prompt regressions, schema mismatches, search-tool integration drift. That risk is covered by the live smoke test instead.

### Modules tested with unit tests (`pnpm test`, fast, deterministic, no API calls)

- **Citations** — `dedupeAndNumber` (URL collisions, ordering stability, empty input); `validateReport` (positive case, missing-number case, unreferenced-source case, no-citations case).
- **Persistence** — round-trip `writeRun` → `loadState` via `node:fs.mkdtempSync` tmpdir; assert JSON shape stability and that `report.md` is written verbatim.
- **Search tool wrapper** — mocked Parallel client: success path returns results unchanged; thrown error becomes `{ error: "..." }` tool result; promise rejection is similarly caught.
- **Progress renderer (non-TTY branch)** — drive a fake `Writable` with `isTTY: false`, feed an event sequence, assert exact stderr lines.
- **CLI parseArgs wrapper** — covers flag combinations (positional vs stdin, `--no-clarify`, `--from-state` + missing file, conflicting flags), default values, and the exit-code mapping for invalid input.

### Live smoke test (`RUN_LIVE=1 pnpm test:live`)

A single canned **Question** ("Compare Vitest and Jest for a TypeScript project") runs the full pipeline against real models and real search. Asserts: a `report.md` exists, is >2KB, and the source list has ≥3 entries. It is a smoke test, not a quality eval — gated on `RUN_LIVE=1` so CI never runs it accidentally.

### Prior art

This is a fresh repo with one `console.log("hey")` source file and an empty test file. No existing patterns to mirror. CLAUDE.md mandates `*.spec.ts` next to source and explicit `import { describe, expect, it } from "vitest"`. The test layout above conforms.

## Out of Scope

- **HTTP service / multi-user mode** — the design is a single-process CLI. A service wrapper is a future concern; the core `runResearch()` function is reusable but no HTTP, auth, queueing, or job state is in scope.
- **Memory across runs** — every **Run** starts cold. No long-term store of prior research, no embedding index of past reports.
- **Crash-resume mid-run** — `--from-state` only resumes from the writer step. Mid-research crash recovery (idempotency keys, partial-write detection, in-flight researcher reattach) is not implemented.
- **MCP servers / pluggable tools** — the LangChain reference supports MCP-loaded tools. We support exactly one search tool (Parallel via Gateway). Native provider web search and Tavily are deliberately _not_ wired up in v1.
- **Native provider server-side web search** — Anthropic's `web_search_20250305` and OpenAI's `web_search_preview` are not used. Detection logic for these (the Python `openai_websearch_called` / `anthropic_websearch_called` shims) is correspondingly absent.
- **Multi-provider model abstraction** — even though the AI Gateway makes provider switching trivial, the v1 default is Anthropic via Gateway. No fallback chain, no per-phase provider routing beyond the two-tier split.
- **Mock-driven E2E orchestration tests** — see Testing Decisions for rationale.
- **Quality evaluation** — no eval harness, no scoring rubric, no DeepResearch-Bench replication. Quality is judged by human inspection of generated reports.
- **GUI / Studio UI** — no LangSmith Studio replacement. `--debug` + `trace.jsonl` is the inspection surface.
- **Rate-limit-aware scheduling** — `maxConcurrentResearchers` is a static cap, not adaptive. Backoff is whatever the AI SDK / Gateway provides.
- **Citation completeness** — we validate that `[N]` references resolve and sources are referenced at least once. We do _not_ validate that every claim in the **Report** has a citation; that's not mechanically checkable.

## Further Notes

- The single biggest deviation from the LangChain reference is the bounded planner + gap-fill round in place of a model-driven supervisor loop (ADR-0002). Implementers should resist the temptation to "just add another round" — the cap is deliberate and predictable cost is a feature.
- The `gateway.tools.parallelSearch({ mode: 'agentic' })` tool returns excerpts directly, which is why we have **no** per-URL summarization step (the Python `summarization_model` is not present in this design). If a future search backend returns raw HTML, that step would need to be added.
- The decision to use `generateObject` for compression rather than a separate compression-model pass means the strong **Researcher** model produces the compressed output, not the cheap compression model. If compression cost ever matters at scale, route the final `generateObject` call to `COMPRESSION_MODEL` — it's a one-line change.
- The Python team's `* 4` chars-per-token approximation for truncation is a known imprecision that hits CJK languages harder. We use the same approximation in the writer's truncation retry; if French/CJK reports are observed to overflow, revisit.
- A live smoke test result file should _not_ be checked into the repo (it changes every run and embeds API-derived content). `.gitignore` should exclude `./reports/`.
