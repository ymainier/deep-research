# Structured-output compression for researcher findings

Status: ready-for-agent

## Parent

`.scratch/deep-research/PRD.md`

## What to build

Replace the researcher's "capture final assistant text as markdown" step with a **structured-output compression call**. After the ReAct loop ends (either by the model deciding it's done, or by hitting `maxResearcherSteps`/`maxSearchesPerResearcher`), make one final `generateObject` call over the full message history that returns:

```ts
type CompressedFindings = {
  queries: string[]; // search queries actually issued
  findings: string; // lossless markdown rewrite of the evidence
  sources: { url: string; title: string }[];
};
```

The schema description on `findings` must explicitly state the lossless-cleanup rule: every fact relevant to the **Sub-topic** is preserved, just reformatted to remove tool-call boilerplate and obvious duplication. This wording matters — it's the contract that lets the writer trust the findings as complete evidence.

`COMPRESSION_MODEL` env var (default `anthropic/claude-haiku-4.5`) is wired but the compression call defaults to the **research-tier model**; document in code that the compression model is a one-line swap when cost matters. Per the PRD, the strong tier producing the structured output is fine for v1.

The writer's input changes from "concatenated raw findings" to "concatenated `CompressedFindings.findings`". `sources` are collected internally but not yet used for citations (that's #04). `queries` is captured for future debugging / `--debug` traces.

## Acceptance criteria

- [ ] Each researcher's final output conforms to the `CompressedFindings` shape, validated by `generateObject`
- [ ] The compression schema description explicitly states "lossless rewrite, not a summary"
- [ ] `COMPRESSION_MODEL` env var is read and exposed in config; the compression call uses `RESEARCH_MODEL` by default with a clear comment that swapping to `COMPRESSION_MODEL` is a one-line change
- [ ] If `generateObject` fails on the compression call (token overflow, schema violation), that researcher returns `null` and the **Run** continues with the remaining researchers
- [ ] The writer receives concatenated `findings` strings, not raw researcher transcripts
- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm format` all pass

## Blocked by

- #02 (phase split)
