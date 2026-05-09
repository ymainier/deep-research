# Failure-handling polish

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Three failure paths the previous slices left soft. All three are critical to making the CLI behave well unattended.

### 1. All-researchers-failed guard

After the researcher batch (and gap-fill batch, if any) completes, if **zero** researchers produced valid `CompressedFindings`, exit with code `1` and a clear stderr message ("no researchers produced findings; aborting"). Do **not** call the writer with an empty findings list — that would either error out unhelpfully or hallucinate a report from no evidence.

If **at least one** researcher succeeded, proceed to the writer with what we have, and emit a stderr warning naming each failed researcher's sub-topic.

### 2. Writer token-limit retry

When the final-report `streamText` call fails with a token-limit error (model-specific error code or message — handle defensively), retry **once** after truncating each researcher's `findings` field to ~50% of its original length (simple character-based slice, using the `* 4` chars-per-token approximation noted in the PRD). On a second failure, emit a stderr warning ("writer overflowed twice; shipping shortest-attempt output") and write whatever the second attempt produced. Do not retry a third time.

### 3. `--debug` and `trace.jsonl`

Add a `--debug` flag. When set, the entrypoint opens `<runDir>/trace.jsonl` and writes one JSON event per line for:

- Phase start/end with timestamps
- Each researcher's start, each search call (query + result count or error), each search-budget breach, each researcher's compression result (success/null), the assess call's input/output, the writer's start/end and any retries.

The same data the progress renderer already produces internally — this slice routes those events to a JSONL sink in addition to the renderer.

## Acceptance criteria

- [ ] All researchers failing: exit code `1`, no `report.md` written, clear stderr message
- [ ] At least one researcher succeeding: report is produced; failed researchers' sub-topics are listed in a stderr warning
- [ ] Writer token-limit retry: at most one retry with truncated findings; second failure produces a stderr warning and ships the second-attempt output
- [ ] `--debug` writes a well-formed JSONL file (each line independently parseable as JSON) covering phase boundaries, researcher lifecycles, search calls, and writer retries
- [ ] Without `--debug`, no `trace.jsonl` is written
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #05 (parallel researchers) — failed-researcher counting depends on the parallel result aggregation
- #08 (persistence + `--from-state`) — `trace.jsonl` lives in the same `runDir`
