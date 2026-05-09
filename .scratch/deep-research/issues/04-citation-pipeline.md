# Citation pipeline: dedup, numbering, post-validation

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Wire a citation pipeline between the researchers and the writer so the **Report** has stable, validated `[N]` references.

Two pure functions form the core (these are the deep-module testable surface):

```ts
type NumberedSource = { n: number; url: string; title: string };

function dedupeAndNumber(researchers: CompressedFindings[]): NumberedSource[];

type ValidationResult = {
  ok: boolean;
  missingNumbers: number[]; // [N] in report not in source list
  unreferencedSources: number[]; // sources never cited
};
function validateReport(
  reportText: string,
  sources: NumberedSource[],
): ValidationResult;
```

`dedupeAndNumber` keys on `url` (case-insensitive, trailing-slash-normalized). Numbering order is stable: first occurrence across researchers (in researcher-order) wins.

The writer prompt is updated to receive a "Available sources:\n[1] https://... — Title\n[2] ..." block and is instructed to cite using only those numbers and to reproduce the same numbered list at the end of the report.

After the writer returns, `validateReport` runs (regex-based, no model call). On mismatch, log a clear warning to stderr (e.g. `[warn] citation validation: 2 unreferenced sources, 1 missing number`) but write the report anyway. **Do not retry the writer.**

## Acceptance criteria

- [ ] `dedupeAndNumber` deduplicates by URL (case-insensitive, trailing slash normalized) and assigns numbers in stable researcher-then-occurrence order
- [ ] `validateReport` correctly identifies missing numbers and unreferenced sources via regex over `[\d+]` references
- [ ] Both functions are pure, exported, and unit-tested per the PRD's testing strategy (positive case, missing-number case, unreferenced-source case, no-citations case, URL-collision case)
- [ ] Writer prompt includes the numbered source list block and instructs the model to cite only from those numbers
- [ ] Validation failures produce a stderr warning line; the report is still written
- [ ] No model call is made for validation
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #03 (structured-output compression)
