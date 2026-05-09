# Progress renderer + stdout/stderr split

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Replace ad-hoc `console.log` calls from earlier slices with a structured progress renderer, and pin the stdout/stderr split.

Renderer interface accepts a small fixed set of events:

```ts
type ProgressEvent =
  | { kind: "phaseStart"; phase: string } // e.g. 'Planning'
  | { kind: "phaseEnd"; phase: string }
  | { kind: "researchersDispatched"; subtopics: string[] }
  | {
      kind: "researcherUpdate";
      index: number;
      subtopic: string;
      searches: number;
      max: number;
      status: "running" | "done" | "failed";
    }
  | { kind: "warning"; message: string };
```

Renderer behavior:

- All output goes to **stderr**, never stdout.
- TTY branch (`process.stderr.isTTY === true`): redraw status block in place using ANSI cursor codes. One updating line per active researcher (`[1] OpenAI's safety approach    [running, search 2/5]`). Phase markers print as terminal-anchored lines above the status block.
- Non-TTY branch: emit plain `[INFO]` / `[WARN]` lines per event. No redraws, no ANSI codes.
- No external dependency. Hand-rolled with `process.stderr.cursorTo`/`clearLine`/`moveCursor`.

The final **Report** streaming changes in this slice too:

- Final-report writer uses `streamText`. Tokens stream to **stdout** as they arrive (so `pnpm research "..." > out.md` produces a clean redirected file).
- The same tokens are accumulated into a buffer and written to `report.md` at the end.

## Acceptance criteria

- [ ] All status output goes to stderr; only the final report streams to stdout
- [ ] In a TTY, per-researcher status lines update in place with current search count
- [ ] In a non-TTY (e.g. redirected stderr, CI), output is plain log lines with no ANSI codes
- [ ] `pnpm research "..." > out.md` produces a `out.md` containing only the report markdown — no progress lines
- [ ] No new third-party dependency added (no `log-update`, `ora`, `listr2`, etc.)
- [ ] Renderer module has a unit test covering the non-TTY branch by feeding a fake `Writable` with `isTTY: false` and asserting the emitted lines for a representative event sequence
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #05 (parallel researchers) — per-researcher progress requires concurrent researchers
