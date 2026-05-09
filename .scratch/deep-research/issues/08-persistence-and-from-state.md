# Persistence shape + `--from-state`

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Formalize the on-disk **Run** representation and add the writer-only re-run path.

Two modules / two entry points:

```ts
type RunState = {
  question: string;
  brief: Brief;
  plan: { subtopics: string[] };
  researchers: CompressedFindings[]; // includes gap-fill batch
  assessment: { complete: boolean; additionalSubtopics: string[] };
  sources: NumberedSource[]; // post-dedupe, pre-write
};

function writeRun(state: RunState, runDir: string): Promise<void>;
function loadState(path: string): Promise<RunState>;
```

`writeRun` writes `state.json` (the full `RunState` as JSON) and `report.md` (the writer's output) under `runDir`. `loadState` reads `state.json` from a path and returns the typed shape.

CLI additions:

- `--from-state <path>` — when set, the entrypoint loads the state.json, skips clarify / brief / plan / research / assess, and runs ONLY the writer over the loaded `sources` and `researchers`. Useful for iterating on the writer prompt without re-paying for research.
- `--out-dir <path>` — overrides the default `./reports/` base directory. Each **Run** still gets its own timestamp subdirectory underneath.

A round-trip test (`writeRun` → `loadState`) using `node:fs.mkdtempSync` confirms JSON shape stability and that `report.md` is written verbatim.

## Acceptance criteria

- [ ] After every successful **Run**, `state.json` and `report.md` exist under `<out-dir>/<timestamp>/`
- [ ] `state.json` contains the full `RunState` shape including `sources` (the deduped + numbered list) and `assessment` (even when no gap-fill ran, recording `complete: true`)
- [ ] `--from-state <path>` skips all phases except the writer; the writer produces a fresh `report.md` in a new timestamped directory
- [ ] `--from-state` with a missing or malformed file exits non-zero with a clear stderr message
- [ ] `--out-dir <path>` redirects all output for the **Run** under that base directory
- [ ] Persistence module has unit tests for the round-trip (write → load) using a tmpdir
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #04 (citation pipeline) — `sources` shape comes from there
- #07 (gap-fill round) — `assessment` shape comes from there
