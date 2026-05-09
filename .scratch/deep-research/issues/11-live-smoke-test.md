# Live smoke test

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

A single end-to-end smoke test that exercises the full pipeline against real APIs, gated behind an environment variable so it never runs in default `pnpm test` / CI.

- New script: `pnpm test:live` — runs vitest with a glob restricted to `*.live.spec.ts` files (or equivalent isolation). Equivalently, the live test file checks `process.env.RUN_LIVE === '1'` at the top and `it.skip`s itself if not set.
- New test file with a single test:
  - Question: `"Compare Vitest and Jest for a TypeScript project"`
  - Runs the CLI's `runResearch` function (or invokes the entrypoint) end-to-end with `--no-clarify`
  - Assertions: a `report.md` exists in the produced run directory; its size is > 2KB; the `state.json`'s `sources` array has length ≥ 3
- The test must not assert on report _content_ — it's a smoke test, not a quality eval. Asserting on text would make it flaky against any prompt change.

Repository hygiene:

- Add `./reports/` to `.gitignore` so smoke-test (and ad-hoc) outputs don't get committed.
- Update `package.json` with the `pnpm test:live` script.
- Briefly document the gating in the README or CLAUDE.md (`RUN_LIVE=1 pnpm test:live`, requires `AI_GATEWAY_API_KEY`).

The default `pnpm test` must remain fast and deterministic — confirm it does not invoke the live test under any condition other than `RUN_LIVE=1`.

## Acceptance criteria

- [ ] `RUN_LIVE=1 AI_GATEWAY_API_KEY=... pnpm test:live` runs the full pipeline against real APIs and passes
- [ ] `pnpm test:live` (without `RUN_LIVE=1`) skips the live test cleanly, exit 0
- [ ] `pnpm test` does NOT invoke the live test under any condition
- [ ] The live test asserts only on file existence, size > 2KB, and `sources.length ≥ 3` — no content assertions
- [ ] `.gitignore` excludes `./reports/`
- [ ] CLAUDE.md or equivalent documentation mentions the live-test gate
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #10 (failure-handling polish) — the live test should exercise the production-ready pipeline including failure guards
