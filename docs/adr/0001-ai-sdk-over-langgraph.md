# Use the Vercel AI SDK instead of LangGraph.js

The reference implementation we're modelled on (LangChain's Open Deep Research) is built on LangGraph and uses graph-engine primitives — `StateGraph`, `add_messages`, custom reducers like `override_reducer`, nested subgraphs — to manage message-thread isolation between the supervisor and per-researcher contexts. We chose to build on the Vercel AI SDK (`ai` package) plus plain TypeScript instead.

The reasoning: most of the LangGraph "clever bits" (separate supervisor message thread, ephemeral per-researcher state, override-reducer-on-list-fields) become trivial when state is just a function argument rather than a graph reducer. The two pieces we genuinely can't easily roll — provider-agnostic tool calling and structured outputs — are first-class in the AI SDK via `generateText({ tools })` and `generateObject({ schema })`. The AI Gateway adds provider-agnostic search tools (notably `gateway.tools.parallelSearch({ mode: 'agentic' })`, which is purpose-built for this use case) without forcing us to wire up Tavily or per-provider native search.

The trade-off we accept: no graph-engine checkpointing or LangSmith Studio UI. For a single-process CLI that runs end-to-end in minutes, neither is load-bearing — `--from-state` covers the only resumption case that actually matters (rerun the writer over saved evidence).
