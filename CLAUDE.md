# Project conventions

## Runtime

- Scripts are executed with `node --strip-types` (not compiled to JS)
- `noEmit: true` in tsconfig is intentional — no build step

## Scripts

- `pnpm research "<question>"` — run the deep-research CLI
- `pnpm test` — run tests once with vitest
- `pnpm test:live` — gated live smoke test (requires `RUN_LIVE=1` and `AI_GATEWAY_API_KEY`)
- `pnpm lint` — eslint
- `pnpm format` — prettier
- `pnpm typecheck` — tsc type check only

## Tests

- Test files live alongside source files (`foo.ts` / `foo.spec.ts`)
- Import from vitest explicitly: `import { describe, expect, it } from "vitest"`

## Package manager

- Use `pnpm` exclusively

## After making changes

After any change to source files or tooling configs (tsconfig, eslint, vite, package.json, etc.), always run:

```
pnpm typecheck && pnpm lint && pnpm test && pnpm format
```

## Agent skills

### Issue tracker

Issues are tracked as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
