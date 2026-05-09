# Open Deep Research

Original post from LangChain is [Open Deep Research](https://www.langchain.com/blog/open-deep-research) post.

## Overview

Open Deep Research is an open-source system from LangChain for tackling complex research tasks. It is designed to be flexible: the model, search tools, and MCP servers can all be swapped, so the same architecture can serve very different investigation styles.

## Why a Flexible Architecture

There is no single "best" way to do research — the right strategy depends on the question. The system is built around three recurring patterns:

1. **Comparison** — e.g. "Compare product A vs. B." Each item is researched independently, then synthesized.
2. **Enumerate-and-rank** — e.g. "Find the top 20 X." Requires broad, open-ended exploration followed by ranking.
3. **Verification** — e.g. "Is claim X true?" Demands depth and careful attention to source credibility.

The architecture matches the strategy to the request rather than forcing every query through the same pipeline.

## Three Phases

### 1. Scope

Turn a vague request into a precise target.

- **Clarification** — a chat model asks follow-up questions when the initial prompt lacks the detail needed to research well.
- **Brief generation** — the conversation is compressed into a short research brief. That brief, not the raw chat, drives the rest of the pipeline and acts as the yardstick for "are we done?".

### 2. Research

A supervisor agent runs the investigation.

- **Supervisor** — decides whether the brief should be split into independent sub-topics and dispatches sub-agents in parallel when it should.
- **Sub-agents** — each one focuses on a single sub-topic, runs a tool-calling loop over search tools or MCP resources, and returns a cited, cleaned-up answer rather than raw tool output.
- **Iteration** — the supervisor reviews returned findings against the brief and can spawn more research to fill gaps.

### 3. Report Writing

Once research is complete, the brief and all sub-agent results are handed to a model that writes the final report in one sequential pass, grounded in the gathered evidence.

## Design Lessons

### Multi-agent vs. single-agent

Splitting work across agents helps for research but hurts for writing. Parallel section-writers produced reports that felt stitched-together and inconsistent, so multi-agent execution is restricted to the research phase; the report itself is written sequentially.

### Context isolation

A single agent juggling several topics runs into context clash: tool output from one topic crowds out another. The post's example compares AI safety approaches across OpenAI, Anthropic, and DeepMind — a single agent investigates each one more shallowly than dedicated sub-agents do. Giving each sub-topic its own agent (and its own context window) lets each thread go deeper.

### Adaptive depth

The supervisor scales effort to the question. Easy asks finish quickly with little fan-out; harder ones trigger more parallel sub-agents and more iteration.

### Token discipline

Deep research is token-hungry. The system fights bloat by compressing chats into briefs, having sub-agents return distilled findings instead of raw tool transcripts, and dropping irrelevant material before it reaches the writer. This keeps cost, latency, and rate-limit pressure under control.

## Try It

- The LangGraph implementation is on GitHub and can be run locally with LangSmith Studio.
- LangChain Academy has courses on building custom deep research agents.
- The Open Agent Platform lets you try it without any local setup.

## Open Questions

The project is still exploratory. Areas the team is still working on include handling tools that return very large payloads, evaluating quality during the run rather than only at the end, and using long-term memory so expensive research can be reused later.
