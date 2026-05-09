# Deep Research

A CLI that turns a user question into a cited Markdown research report by orchestrating an LLM, web search, and a small pipeline of planning / researching / writing phases.

## Language

**Question**:
The raw user-supplied prompt that starts a run.
_Avoid_: Query (overloaded with search-engine query), prompt (overloaded with model prompt).

**Clarification**:
A single optional follow-up turn where the model asks the user to disambiguate the **Question** before any research starts. Capped at one round.
_Avoid_: Follow-up, refinement.

**Brief**:
The precise, self-contained research target derived from the **Question** (and **Clarification**, if any). Drives every downstream phase and is the yardstick for "are we done?".
_Avoid_: Spec, requirements, prompt.

**Plan**:
The decomposition of a **Brief** into one or more **Sub-topics**. Produced by a single planner call, not a model loop.

**Sub-topic**:
A scoped piece of the **Brief** suitable for a single **Researcher** to investigate independently.
_Avoid_: Section (that's a report concept), task.

**Researcher**:
An ephemeral agent that takes one **Sub-topic**, runs a bounded ReAct loop over web search, and returns **Compressed findings**. Multiple **Researchers** run in parallel, one per **Sub-topic**.
_Avoid_: Sub-agent, worker.

**Compressed findings**:
A **Researcher**'s structured final output — `{ queries, findings, sources }`. A lossless cleanup of the researcher's transcript, not a summary: every fact relevant to the **Sub-topic** is preserved.
_Avoid_: Summary (it isn't), report (that's the final artifact).

**Source**:
A `{ url, title }` pair attached to a piece of evidence. Sources are deduplicated across all **Researchers** before the report is written, then numbered for citation.

**Gap-fill round**:
An optional second pass after the initial **Researchers** finish, in which the model assesses **Compressed findings** against the **Brief** and dispatches additional **Researchers** for any missing **Sub-topics**. Hard-capped at one occurrence per **Run**.
_Avoid_: Iteration, retry.

**Report**:
The final Markdown artifact written by a single sequential model call from the **Brief** plus all **Compressed findings**. Cited using numbered references resolved against the deduplicated **Source** list.

**Run**:
A single end-to-end execution of the CLI, persisted under `./reports/{timestamp}/` as `state.json` plus `report.md`.

## Relationships

- A **Question** (optionally refined by one **Clarification**) produces exactly one **Brief**.
- A **Brief** produces one **Plan** containing one or more **Sub-topics**.
- Each **Sub-topic** is investigated by exactly one **Researcher**, which produces **Compressed findings**.
- A **Run** has at most one **Gap-fill round**, which may add additional **Sub-topics** and **Researchers**.
- All **Compressed findings** in a **Run** plus the **Brief** produce one **Report**.
- **Sources** are owned by **Compressed findings** (per-researcher) and re-numbered globally before report writing.

## Example dialogue

> **Dev:** "If the **Gap-fill round** decides nothing's missing, do we still write a **Report**?"
> **Domain expert:** "Yes — the gap-fill is purely additive. It can spawn more **Researchers** but never blocks the **Report**. The **Brief** plus whatever **Compressed findings** we have at that point is always what the writer sees."

> **Dev:** "What if a **Researcher** fails entirely?"
> **Domain expert:** "Its **Compressed findings** are dropped from the **Run**. As long as at least one **Researcher** succeeded, the **Report** is still produced — with a stderr warning. If all of them fail, the **Run** aborts with no **Report**."

## Flagged ambiguities

- "search" was used for both the user **Question** and individual web-search tool calls inside a **Researcher** — resolved: the user input is a **Question**; tool calls are just "searches" (lowercase, no domain meaning).
- "supervisor" appears in the LangChain reference architecture but is not a concept in this project — we have a **Plan** + optional **Gap-fill round**, not a model-driven supervisor loop. See ADR-0002.
