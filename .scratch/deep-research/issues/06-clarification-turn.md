# Clarification turn

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Add the optional **Clarification** turn to the front of the pipeline.

Flow:

1. After parsing the **Question**, run a `generateObject` call returning `{ needClarification: boolean, question?: string }`.
2. If `needClarification === true` and `--no-clarify` was not passed: print the clarifying question to stderr, read one line from stdin via `node:readline/promises`, and append the answer to the message thread that brief generation will consume.
3. **Hard cap of 1 round.** Even if the model wants another, the code does not ask again.
4. If the user sends EOF or an empty line: exit code `2` with a stderr message "cancelled, no report written".

CLI surface additions:

- `--no-clarify` flag — skips step 1 entirely (the message thread used by brief generation just contains the **Question**).
- **Stdin fallback for the question itself**: if no positional argument is given, read the **Question** from stdin until EOF. This composes with `echo "..." | pnpm research`.

Exit code mapping is fixed across the CLI:

- `0` — report written (even if validation warnings)
- `1` — unrecoverable error (missing API key, all-researchers-failed, model API errors after retries)
- `2` — user cancelled at clarification prompt

The clarification prompt and brief-generation prompt are verbatim ports from the LangChain reference (see PRD's hybrid-port decision).

The **Report**'s output language must match the input language of the **Question**. The verbatim-ported writer prompt already enforces this; this slice does not need to add new logic, just preserve the prompt fragment.

## Acceptance criteria

- [ ] Running with an ambiguous question triggers a clarifying question on stderr and reads one line of input
- [ ] `--no-clarify` skips the clarification call entirely
- [ ] Clarification is hard-capped at 1 round in code (not just by prompt) — even if the model returns `needClarification: true` again on a hypothetical second turn, the code does not re-prompt
- [ ] Empty input or EOF at the prompt exits with code `2` and a clear stderr message
- [ ] No positional argument + stdin readable: question is read from stdin
- [ ] No positional argument + stdin empty/closed: exits non-zero with usage message
- [ ] Exit codes follow the 0 / 1 / 2 mapping
- [ ] A French/Spanish question still produces a French/Spanish report (verifiable manually; relies on the verbatim-ported writer prompt)
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #02 (phase split)
