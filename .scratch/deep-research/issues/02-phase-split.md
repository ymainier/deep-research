# Phase split: brief → plan → sequential researchers → writer

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Replace the single model call from issue #01 with the four-phase pipeline: **brief generation** → **plan** → **researcher loop** (run sequentially over the planned **Sub-topics**) → **report writer**.

- **Brief generation** — one `generateObject` call. Input: the message thread containing the **Question**. Output: a `Brief` (start with a single string field for now; richer shape can come later).
- **Plan** — one `generateObject` call. Input: the **Brief**. Output: `{ subtopics: string[] }`.
- **Researcher loop** — for each **Sub-topic**, run a bounded `generateText` ReAct loop with the Parallel Search tool. Caps are **code-enforced**, not just prompt-enforced:
  - `maxResearcherSteps = 8` — terminate the loop after this many model turns regardless of model intent
  - `maxSearchesPerResearcher = 5` — refuse further search tool calls once hit; the search-tool wrapper returns `{ error: "search budget exhausted" }` so the model can finish gracefully
  - The researcher's final assistant text is captured as raw markdown findings (structured-output compression comes in #03)
- **Writer** — one `generateText` call producing the final markdown **Report** from the **Brief** and concatenated researcher findings.

This slice is still sequential — no parallelism, no `Promise.all`, no clarification, no compression, no gap-fill. Researchers run one at a time. That's deliberate; #05 introduces parallelism.

Prompts for brief, plan, researcher, and writer should be exported `const` strings in a single prompts module. Verbatim ports are fine for brief / writer per the PRD's hybrid-port decision; the planner and researcher prompts are new (no `think_tool` references, search-budget rules reinforced in prose).

## Acceptance criteria

- [ ] `pnpm research "<question>"` produces a Markdown report whose content reflects multi-sub-topic research (the researcher prompts and writer prompt should produce structured output even without explicit citation handling)
- [ ] The plan output is truncated to `maxConcurrentResearchers = 4` if the model returns more sub-topics (cap is a constant for now; CLI flag arrives in #05)
- [ ] When a researcher reaches `maxSearchesPerResearcher`, further search calls return an error tool result and the loop continues until the model produces text or hits `maxResearcherSteps`
- [ ] When a researcher reaches `maxResearcherSteps`, the loop terminates and whatever text the model has produced is captured as findings
- [ ] All four prompts live in a single prompts module, each annotated with a one-line comment naming the role that uses it
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #01 (walking skeleton)
