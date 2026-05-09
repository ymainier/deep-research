# Big picture

It's a **LangGraph agent that produces a Markdown research report from a user question**, built around a "scope → research → write" three-phase pipeline. The interesting design choice is that the _research_ phase is multi-agent (a supervisor delegating to parallel researcher sub-agents), but the _writing_ phase is single-shot. This split is deliberate — and the rationale is the most interesting part of the project.

## The codebase: 5 files

| File                 | Role                                                                              |
| -------------------- | --------------------------------------------------------------------------------- |
| `deep_researcher.py` | The whole graph — nodes, subgraphs, routing, retry logic                          |
| `state.py`           | Typed state (`TypedDict`/Pydantic) and structured-output schemas                  |
| `prompts.py`         | All 8 prompt templates as module-level string constants                           |
| `configuration.py`   | `Configuration` Pydantic model exposed to the LangGraph Studio UI                 |
| `utils.py`           | Tavily search wrapper, MCP loader, native search detection, `think_tool`, helpers |

# The graph topology

Three nested `StateGraph`s:

```
deep_researcher (AgentState)
├── clarify_with_user        ← optional turn 1
├── write_research_brief     ← turn 2: structured brief
├── research_supervisor      ← embedded supervisor_subgraph
│     ├── supervisor (binds 3 tools)
│     └── supervisor_tools   ← spawns researcher_subgraph in parallel
│             └── researcher_subgraph (per topic)
│                   ├── researcher       ← ReAct loop with search
│                   ├── researcher_tools
│                   └── compress_research
└── final_report_generation  ← single-shot writeup
```

Notable: the researcher subgraph is **not** declared as a LangGraph node in the supervisor. It's invoked directly via `asyncio.gather([researcher_subgraph.ainvoke(...) for each topic])` inside `supervisor_tools`. That's how parallelism works — Python `asyncio` orchestrating real LangGraph runs.

# Phase 1 — Scoping

## `clarify_with_user`

Asks one follow-up question if the brief is ambiguous, then exits. It's gated behind the `allow_clarification` flag so non-interactive runs (e.g. evals) skip it.

The model is invoked with `.with_structured_output(ClarifyWithUser)` returning `{need_clarification: bool, question: str, verification: str}`. Routing branches on `need_clarification`.

The prompt itself contains rules like "if you've already asked a clarifying question, almost always don't ask another", "ask about acronyms or unknown terms", and instructs markdown formatting since the question is rendered to the user. Source: [open_deep_research/prompts.py L3-41].

**Why it exists:** OpenAI explicitly noted that users rarely give enough context for a deep-research run. A single clarification turn fixes most ambiguity at near-zero cost; without it, you waste 10+ minutes and dollars worth of tokens producing the wrong report.

## `write_research_brief`

Calls the model with `.with_structured_output(ResearchQuestion)`. Uses the `transform_messages_into_research_topic_prompt` whose rules are: maximize specificity, fill gaps as open-ended (don't invent constraints), use first-person ("I"), and include source-quality guidance (academic → primary papers, people → LinkedIn, etc.).

Then it builds the supervisor's _separate_ message thread via the `override_reducer` trick (see "State design" below), seeding it with the formatted `lead_researcher_prompt` as a system message and the brief as a human message.

# Phase 2 — Research (the multi-agent loop)

## Supervisor

A simple two-node loop: `supervisor` → `supervisor_tools` → back. The supervisor model has exactly **3 tools bound**:

- `ConductResearch(research_topic: str)` — dispatches a researcher subgraph
- `ResearchComplete()` — signal-only, exits the loop
- `think_tool(reflection: str)` — pure reflection, no I/O

`think_tool` is a clever pattern. It's a no-op tool that just echoes its argument back as a `ToolMessage`. The point is to force the model to externalize reasoning as a tool call, which:

1. Makes the trace inspectable
2. Slots cleanly into the ReAct loop's tool-use rhythm rather than making the supervisor produce a free-text "thought" that's harder to constrain

The `lead_researcher_prompt` explicitly tells the supervisor: use `think_tool` _before_ `ConductResearch` (plan), and _after_ receiving results (assess). And critically: **don't call `think_tool` in parallel with other tools** — otherwise the reflection would happen before the results are observed, defeating its purpose.

Scaling rules baked into the prompt (these are crucial):

- Simple lookups → 1 sub-agent
- Comparisons "A vs B vs C" → one sub-agent per element
- Default: **bias toward a single sub-agent**

This last bullet is the interesting one. The blog post is explicit that they tested both single-agent and multi-agent approaches and found single-agent performs _worse_ for queries with multiple sub-topics (e.g. "compare OpenAI vs Anthropic vs Google on AI safety") because the single context window has to juggle tool feedback for all sub-topics simultaneously, leading to context clash. So they use multi-agent only when needed, with parallelism limited by `max_concurrent_research_units`.

## `supervisor_tools` — exit conditions

Three ways to leave the loop, and they're all stacked as guards:

1. `research_iterations > max_researcher_iterations` (hard ceiling)
2. No tool calls in the last AI message (model gave up calling tools)
3. `ResearchComplete` was called (clean exit)

When `ConductResearch` is called with N topics, the code slices to `max_concurrent_research_units` and sends overflow calls back as error `ToolMessage`s, telling the model to retry with fewer units. Then `asyncio.gather` invokes researcher subgraphs in parallel.

## Researcher subgraph

Standard ReAct: `researcher` → `researcher_tools` → `researcher` until exit, then `compress_research`. Tools available are `search` (Tavily/OpenAI/Anthropic native/MCP, configurable), `think_tool`, and `ResearchComplete`.

Two safety rails worth noting:

**Hard search budget in the prompt**: simple queries 2-3 searches max, complex 5 max, always stop after 5. This is critical to prevent the agent from infinite-looping on a poorly-scoped sub-topic — search APIs cost money and tokens.

**`execute_tool_safely`**: tool calls are dispatched via `asyncio.gather` but each is wrapped in try/except. If the Tavily API blows up on one query, the rest still complete. Without this, one flaky tool call would abort an entire research batch.

**Native search detection**: when using OpenAI's `web_search_preview` or Anthropic's `web_search_20250305`, the tool runs server-side at the model API level — there's no `tool_calls` in the AI message at all. So `researcher_tools` checks `openai_websearch_called()` and `anthropic_websearch_called()` to detect this case and not exit prematurely thinking the model didn't call any tools.

## `compress_research` — the design crux

After the ReAct loop ends, this node uses a **different model** (the `compression_model`, often cheaper like `gpt-4.1-mini`) to take the entire researcher message thread (lots of raw tool output) and produce a clean summary structured as:

```
**List of Queries and Tool Calls Made**
**Fully Comprehensive Findings**
**List of All Relevant Sources (with citations in the report)**
```

The prompt is interesting because it explicitly tells the model **not** to summarize: "All relevant information should be repeated and rewritten verbatim, but in a cleaner format". The reasoning given in-prompt is that another LLM will merge multiple compressed reports later and can't recover information lost here.

This is the inverse of usual LLM advice. They want a **lossless cleanup**, not a summary. The compression here means "remove tool-call boilerplate and obvious dups", not "shrink the content".

Token-limit handling: up to 3 retries, each removing older messages via `remove_up_to_last_ai_message()`. So if the raw context overflows the compression model, it sheds oldest first (rather than truncating mid-message which would corrupt structure).

# Phase 3 — Final report

Single LLM call. Takes `research_brief`, full message history, and concatenated `notes` (one compressed summary per researcher) and produces Markdown.

The prompt is deliberately _not_ a system message — it's one big `HumanMessage` containing everything. This is a quirk worth noting: it gives the model a single complete "task" presentation rather than splitting between system context and user request.

Hard rules embedded:

- **Output language must match user input language** — they emphasize this with `CRITICAL` because deep-research bench has 50 Chinese tasks and earlier versions would drift to English
- Numbered citations sequentially with no gaps; sources as a Markdown list at end
- Structure adapts to query type (comparison vs list vs overview vs simple answer — each gets a different layout sketch in the prompt)

Token-limit retry: tries the call. If it fails on token limit, truncate findings to `model_token_limit * 4` chars (the \*4 is a rough char-per-token approximation). On further retries, shave 10% per attempt, up to 3.

# State design — the clever bits

## `override_reducer`

```python
def override_reducer(current_value, new_value):
    if isinstance(new_value, dict) and new_value.get("type") == "override":
        return new_value.get("value", new_value)
    else:
        return operator.add(current_value, new_value)
```

Default LangGraph behaviour for list fields is to _append_ concurrent updates. But sometimes you need to _replace_. So they overload: pass a list normally to append, or pass `{"type": "override", "value": [...]}` to replace.

Used in two places:

1. `write_research_brief` resets `supervisor_messages` (don't want stale clarification turns leaking into the supervisor's clean context)
2. `final_report_generation` clears `notes` at the end (frees memory in long-running deployments)

It's a nice trick — keeps the default ergonomic for the common case, with an opt-in escape hatch.

## Three nested state types

| State             | Why separate                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| `AgentState`      | User-facing `messages`, plus internal `supervisor_messages`, `notes`, etc. |
| `SupervisorState` | Just what the supervisor loop reads/writes                                 |
| `ResearcherState` | Per-task context; ephemeral, one per parallel researcher                   |

The supervisor state is **not a `MessagesState`** — it's a plain `TypedDict` with its own `supervisor_messages` field. This is because the supervisor's conversation is a totally separate thread from the user's. If both used the same `messages` field with `add_messages`, they'd interleave and you'd get a chaotic context.

Structured outputs (`ClarifyWithUser`, `ResearchQuestion`, `ConductResearch`, `ResearchComplete`, `Summary`) are Pydantic models acting as typed contracts for `.with_structured_output()` and `.bind_tools()`. They're not in the graph state — they're per-call schemas.

# The four-model setup

Distinct models for distinct jobs (all set in `Configuration`):

| Role                  | Default        | Why                                                              |
| --------------------- | -------------- | ---------------------------------------------------------------- |
| `summarization_model` | `gpt-4.1-mini` | Per-URL webpage summarization (high volume, cheap model is fine) |
| `research_model`      | `gpt-4.1`      | Powers supervisor + researcher (needs tool-calling skill)        |
| `compression_model`   | `gpt-4.1`      | Cleanup pass on researcher trajectories                          |
| `final_report_model`  | `gpt-4.1`      | One-shot report writer                                           |

The tiered approach means cost-sensitive deployments can swap a cheap model into the high-volume slots (summarization, compression) while keeping a strong one for the report. Constraint: any model used **must support structured outputs and tool calling** — that's what `init_chat_model()` abstracts over.

# Why this architecture (the "good arguments" part)

The blog post and the design itself argue several things worth thinking about:

**Multi-agent is only good for parallel research, not parallel writing.** They tried multi-agent writeup and got disjointed reports because sub-agents can't see each other's drafts. So parallelize information gathering (where independence is fine), centralize synthesis (where coherence matters).

**Compression as a memory-management primitive.** Each researcher's trajectory might be 50K tokens of tool output. The supervisor can't hold N researchers' worth of that. Compression collapses it to a few KB while preserving information. This is essentially manual context-window management — the system's overall context is the supervisor's, and compression is what keeps it tractable.

**`think_tool` over chain-of-thought prose.** Forcing reflection through a no-op tool call gives you an inspectable trace and avoids the "AI thought" prose pattern that's harder to constrain. Worth stealing for any agent.

**Hard budgets everywhere.** Every loop has a configurable cap (`max_researcher_iterations`, `max_concurrent_research_units`, `max_react_tool_calls`, `max_structured_output_retries`). Agents without budgets are unproductive in expectation — at scale you'll get tail runs that loop forever. The defensive coding around `execute_tool_safely`, the token-limit retries, the overflow ToolMessage on too many parallel calls — these are the unglamorous bits that make it work in production.

# What I'd flag as questionable / interesting

- **The `* 4` chars-per-token approximation** for truncation is rough. Cyrillic/CJK can hit ~1.5 chars/token. They probably don't care because eval is mostly English/Chinese with Chinese using BPE that hits closer to 1-2 chars/token on GPT-4.1's tokenizer, but it's a known imprecision.
- **`compress_research_simple_human_message`** is a static string appended after the system prompt. The naming "simple" hints there used to be other variants. You can see vestiges of past iterations.
- **No memory across runs.** Every run starts cold. The blog itself raises this as a future direction ("Deep research reports are valuable... can we leverage these with long-term memory?"). Currently a self-contained pipeline.
- **The supervisor can't see what researchers are doing in real time** — only their final compressed output. This is a deliberate isolation choice (keeps supervisor context small) but means the supervisor can't redirect a researcher mid-run.

# Sources

- DeepWiki indexed copy of the repo at commit `5b9256`: https://deepwiki.com/langchain-ai/open_deep_research
- Pages used: [Overview](https://deepwiki.com/langchain-ai/open_deep_research/1-overview), [Workflow](https://deepwiki.com/langchain-ai/open_deep_research/3.1-deep-research-agent-workflow), [State Management](https://deepwiki.com/langchain-ai/open_deep_research/3.2-state-management), [Prompts](https://deepwiki.com/langchain-ai/open_deep_research/3.5-agent-prompts-and-instructions)
- LangChain blog post on the design rationale: https://blog.langchain.com/open-deep-research/
- Repo: https://github.com/langchain-ai/open_deep_research

Want me to drill into any specific part — the actual full prompt text of one of them, the Tavily/MCP tool wiring, or the supervisor's parallelism logic?
