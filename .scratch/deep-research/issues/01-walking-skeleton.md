# Walking skeleton: `pnpm research` end-to-end

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

The minimal end-to-end **Run**: `pnpm research "<question>"` parses a positional **Question**, makes a single `generateText` call against the research-tier model with `gateway.tools.parallelSearch({ mode: 'agentic' })` enabled as the only tool, and writes the model's text output to a Markdown file under `./reports/{timestamp}/report.md`.

This slice exists to prove the wiring through every layer: AI Gateway authentication, Parallel Search tool resolution, model output capture, and disk write. No clarification, no plan/researcher split, no compression, no citation handling, no progress UX, no parallelism.

The new `pnpm research` script replaces the existing `pnpm dev` script in `package.json`. The script invokes the entrypoint with `node --strip-types`.

Configuration is read from environment variables only:

- `AI_GATEWAY_API_KEY` (required) — used by the Vercel AI SDK's gateway provider
- `RESEARCH_MODEL` (optional, default `anthropic/claude-sonnet-4.6`)

## Acceptance criteria

- [ ] `pnpm research "<question>"` runs to completion against real APIs and produces a non-empty `./reports/{timestamp}/report.md`
- [ ] The `pnpm dev` script is removed from `package.json`; `pnpm research` is added
- [ ] Missing `AI_GATEWAY_API_KEY` exits non-zero with a clear stderr message before any model call is attempted
- [ ] Missing positional **Question** argument exits non-zero with a usage message
- [ ] `RESEARCH_MODEL` env var, when set, overrides the default model ID
- [ ] The timestamp directory format is sortable (e.g. `YYYY-MM-DDTHH-mm-ss`) and stable across runs
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass
- [ ] No third-party CLI argument parser added — use `node:util.parseArgs`

## Blocked by

None — can start immediately.
