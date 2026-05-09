# Gap-fill round

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

After the first batch of **Researchers** completes, run an **assess** call that decides whether a second (and final) batch is needed.

Flow:

1. First batch runs as before (planner → parallel researchers → `CompressedFindings[]`).
2. **Assess** — one `generateObject` call with input `(Brief, CompressedFindings[])` and output `{ complete: boolean, additionalSubtopics: string[] }`. Prompt is new (no Python equivalent); makes clear the call is "are there gaps in the evidence vs. the brief, and if so, what specific sub-topics should fill them?".
3. If `complete === false` and `additionalSubtopics` is non-empty: dispatch one more parallel batch using the same researcher loop, capped at `maxConcurrentResearchers`. Merge the new `CompressedFindings[]` into the existing list.
4. **Hard cap of 2 rounds total per Run.** No third round, regardless of what the assessor says.
5. If `complete === true` or `additionalSubtopics` is empty: skip directly to citation pipeline + writer.

The assessor's prompt is a new addition to the prompts module.

The full set of `CompressedFindings` (first batch + gap-fill) feeds the existing citation pipeline and writer — no changes there.

## Acceptance criteria

- [ ] After the first researcher batch, an assess call always runs (unless the first batch produced zero successful researchers — that case is handled by #10's all-fail guard)
- [ ] When `complete: false` with non-empty `additionalSubtopics`, a second batch dispatches in parallel; results are merged with the first batch
- [ ] When `complete: true` or `additionalSubtopics: []`, no second batch runs
- [ ] No third round can occur regardless of assessor output (verifiable by code inspection — the assess call is invoked exactly once per Run)
- [ ] A new assessor prompt is added to the prompts module with a one-line role comment
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #04 (citation pipeline)
- #05 (parallel researchers)
