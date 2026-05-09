import { gateway } from "@ai-sdk/gateway";
import {
  generateObject,
  generateText,
  jsonSchema,
  stepCountIs,
  streamText,
} from "ai";
import type { ModelMessage } from "ai";
import { dedupeAndNumber, validateReport } from "./citations.ts";
import type { NumberedSource } from "./citations.ts";
import { truncatePlan } from "./plan.ts";
import type { RunState } from "./persistence.ts";
import type { ProgressRenderer } from "./progress.ts";
import { harvestSources } from "./researcher.ts";
import { isTokenLimitError, truncateFindings } from "./writer.ts";
import {
  ASSESS_PROMPT,
  BRIEF_PROMPT,
  PLAN_PROMPT,
  RESEARCHER_PROMPT,
  WRITER_PROMPT,
} from "./prompts.ts";

export const MAX_RESEARCHER_STEPS = 8;
export const MAX_SEARCHES_PER_RESEARCHER = 5;
export const MAX_CONCURRENT_RESEARCHERS = 4;

export class NoResearchersError extends Error {
  constructor() {
    super("no researchers produced findings; aborting");
    this.name = "NoResearchersError";
  }
}

export type Brief = string;

export type CompressedFindings = {
  queries: string[];
  findings: string;
  sources: { url: string; title: string }[];
};

const briefSchema = jsonSchema<{ brief: string }>({
  type: "object",
  properties: { brief: { type: "string" } },
  required: ["brief"],
  additionalProperties: false,
});

const planSchema = jsonSchema<{ subtopics: string[] }>({
  type: "object",
  properties: {
    subtopics: { type: "array", items: { type: "string" } },
  },
  required: ["subtopics"],
  additionalProperties: false,
});

const assessmentSchema = jsonSchema<{
  complete: boolean;
  additionalSubtopics: string[];
}>({
  type: "object",
  properties: {
    complete: { type: "boolean" },
    additionalSubtopics: { type: "array", items: { type: "string" } },
  },
  required: ["complete", "additionalSubtopics"],
  additionalProperties: false,
});

const compressedFindingsSchema = jsonSchema<CompressedFindings>({
  type: "object",
  description:
    "Compressed researcher findings: a lossless rewrite, not a summary.",
  properties: {
    queries: {
      type: "array",
      items: { type: "string" },
      description: "Search queries actually issued during the research loop.",
    },
    findings: {
      type: "string",
      description:
        "Lossless markdown rewrite of the evidence. This is a lossless rewrite, not a summary: every fact relevant to the Sub-topic is preserved, just reformatted to remove tool-call boilerplate and obvious duplication.",
    },
    sources: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url: { type: "string" },
          title: { type: "string" },
        },
        required: ["url", "title"],
        additionalProperties: false,
      },
      description: "Distinct {url, title} sources cited in the findings.",
    },
  },
  required: ["queries", "findings", "sources"],
  additionalProperties: false,
});

const COMPRESSION_INSTRUCTION = `Compress the transcript above into a CompressedFindings object.

- "queries": the search queries actually issued during the loop.
- "findings": a lossless markdown rewrite of the evidence. This is a lossless rewrite, not a summary — preserve every fact relevant to the Sub-topic; only remove tool-call boilerplate and obvious duplication.
- "sources": every distinct {url, title} cited in the evidence.`;

function serializeTranscript({
  text,
  toolResults,
}: {
  text: string;
  toolResults: readonly { toolName: string; input: unknown; output: unknown }[];
}): string {
  const parts: string[] = [];
  parts.push("Researcher transcript follows.");
  if (toolResults.length > 0) {
    parts.push("\nTool calls and results:");
    toolResults.forEach((r, i) => {
      parts.push(
        `\n--- [${i + 1}] tool: ${r.toolName} ---\ninput: ${JSON.stringify(r.input)}\noutput: ${JSON.stringify(r.output)}`,
      );
    });
  }
  if (text.trim().length > 0) {
    parts.push(`\nResearcher final text:\n${text}`);
  }
  return parts.join("\n");
}

async function runResearcher({
  brief,
  subtopic,
  model,
  index,
  renderer,
}: {
  brief: string;
  subtopic: string;
  model: string;
  index: number;
  renderer?: ProgressRenderer;
}): Promise<CompressedFindings | null> {
  const userPrompt = `Brief:\n${brief}\n\nSub-topic to investigate:\n${subtopic}`;
  const tools = {
    web_search: gateway.tools.parallelSearch({ mode: "agentic" }),
  };
  renderer?.emit({
    kind: "researcherUpdate",
    index,
    subtopic,
    searches: 0,
    max: MAX_SEARCHES_PER_RESEARCHER,
    status: "running",
  });
  const result = await generateText({
    model,
    system: RESEARCHER_PROMPT,
    prompt: userPrompt,
    tools,
    stopWhen: stepCountIs(MAX_RESEARCHER_STEPS),
    // Code-enforced search budget: once the model has issued
    // MAX_SEARCHES_PER_RESEARCHER calls, deactivate the tool so further
    // calls are impossible. The proper budget/error tool-result wrapper
    // (`createBudgetedSearch` in researcher.ts) is the deep-module
    // testable surface and is ready to plug in when we move to a
    // client-side search backend; today the gateway runs parallelSearch
    // server-side and ParallelSearchOutput already includes a
    // ParallelSearchError shape for thrown/rejected requests, so error
    // tool-results reach the model without our wrapper.
    prepareStep: ({ steps }) => {
      const used = steps.reduce(
        (n, s) =>
          n + s.toolCalls.filter((c) => c.toolName === "web_search").length,
        0,
      );
      renderer?.emit({
        kind: "researcherUpdate",
        index,
        subtopic,
        searches: used,
        max: MAX_SEARCHES_PER_RESEARCHER,
        status: "running",
      });
      if (used >= MAX_SEARCHES_PER_RESEARCHER) {
        return { activeTools: [] };
      }
      return {};
    },
  });
  const usedSearches = result.toolCalls.filter(
    (c) => c.toolName === "web_search",
  ).length;

  // Sources are harvested deterministically from the structured tool
  // results. The compression model often can't recover URLs from a
  // server-executed parallelSearch transcript (the typed results don't
  // always survive into response.messages). We let the model own
  // `findings` (lossless rewrite) and `queries`; sources come from code.
  const harvested = harvestSources(result.toolResults);

  // Build compression input from the model's final text + a serialized
  // dump of tool results. We can't replay `result.response.messages`
  // directly: the gateway-side parallelSearch tool's results don't
  // survive into response.messages as the tool_result blocks Anthropic
  // requires, so the API rejects the replay with "Tool results are
  // missing for tool calls …".
  const transcript = serializeTranscript({
    text: result.text,
    toolResults: result.toolResults,
  });

  try {
    // Compression call defaults to the research-tier model. Per the PRD,
    // swap to config.compressionModel when cost matters — one-line change.
    const compressed = await generateObject({
      model,
      schema: compressedFindingsSchema,
      messages: [
        { role: "user", content: userPrompt },
        { role: "user", content: transcript },
        { role: "user", content: COMPRESSION_INSTRUCTION },
      ],
    });
    renderer?.emit({
      kind: "researcherUpdate",
      index,
      subtopic,
      searches: usedSearches,
      max: MAX_SEARCHES_PER_RESEARCHER,
      status: "done",
    });
    return { ...compressed.object, sources: harvested };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    renderer?.emit({
      kind: "warning",
      message: `compression failed for sub-topic ${JSON.stringify(subtopic)}: ${message}`,
    });
    renderer?.emit({
      kind: "researcherUpdate",
      index,
      subtopic,
      searches: usedSearches,
      max: MAX_SEARCHES_PER_RESEARCHER,
      status: "failed",
    });
    return null;
  }
}

async function dispatchBatch({
  subtopics,
  brief,
  model,
  renderer,
  indexOffset = 1,
}: {
  subtopics: string[];
  brief: string;
  model: string;
  renderer?: ProgressRenderer;
  indexOffset?: number;
}): Promise<CompressedFindings[]> {
  renderer?.emit({ kind: "researchersDispatched", subtopics });
  const settled = await Promise.all(
    subtopics.map(async (subtopic, i) => {
      const index = indexOffset + i;
      try {
        return await runResearcher({
          brief,
          subtopic,
          model,
          index,
          renderer,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        renderer?.emit({
          kind: "warning",
          message: `researcher failed for sub-topic ${JSON.stringify(subtopic)}: ${message}`,
        });
        return null;
      }
    }),
  );
  return settled.filter((r): r is CompressedFindings => r !== null);
}

export async function runResearch({
  question,
  messages,
  model,
  maxParallel = MAX_CONCURRENT_RESEARCHERS,
  renderer,
  onChunk,
}: {
  question: string;
  messages: ModelMessage[];
  model: string;
  maxParallel?: number;
  renderer?: ProgressRenderer;
  onChunk?: (chunk: string) => void;
}): Promise<{ state: RunState; report: string }> {
  renderer?.emit({ kind: "phaseStart", phase: "Brief" });
  const briefResult = await generateObject({
    model,
    system: BRIEF_PROMPT,
    messages,
    schema: briefSchema,
  });
  const brief = briefResult.object.brief;
  renderer?.emit({ kind: "phaseEnd", phase: "Brief" });

  renderer?.emit({ kind: "phaseStart", phase: "Plan" });
  const planResult = await generateObject({
    model,
    system: PLAN_PROMPT,
    prompt: brief,
    schema: planSchema,
  });
  const subtopics = truncatePlan(planResult.object.subtopics, maxParallel);
  renderer?.emit({ kind: "phaseEnd", phase: "Plan" });

  renderer?.emit({ kind: "phaseStart", phase: "Researchers" });
  const compressed = await dispatchBatch({
    subtopics,
    brief,
    model,
    renderer,
  });
  renderer?.emit({ kind: "phaseEnd", phase: "Researchers" });

  // Gap-fill round: at most one assess call, at most one extra batch.
  // Hard cap of 2 rounds total per Run is structural — there is exactly
  // one call site for the assessor and no surrounding loop.
  let assessment: { complete: boolean; additionalSubtopics: string[] } = {
    complete: true,
    additionalSubtopics: [],
  };
  if (compressed.length > 0) {
    renderer?.emit({ kind: "phaseStart", phase: "Assess" });
    const assessResult = await generateObject({
      model,
      system: ASSESS_PROMPT,
      prompt: `Brief:\n${brief}\n\nFindings so far:\n${compressed
        .map((c, i) => `[${i + 1}] ${c.findings}`)
        .join("\n\n---\n\n")}`,
      schema: assessmentSchema,
    });
    assessment = assessResult.object;
    renderer?.emit({ kind: "phaseEnd", phase: "Assess" });
    if (!assessment.complete && assessment.additionalSubtopics.length > 0) {
      const gapSubtopics = truncatePlan(
        assessment.additionalSubtopics,
        maxParallel,
      );
      renderer?.emit({ kind: "phaseStart", phase: "Gap-fill researchers" });
      const gapFindings = await dispatchBatch({
        subtopics: gapSubtopics,
        brief,
        model,
        renderer,
        indexOffset: subtopics.length + 1,
      });
      compressed.push(...gapFindings);
      renderer?.emit({ kind: "phaseEnd", phase: "Gap-fill researchers" });
    }
  }

  if (compressed.length === 0) {
    throw new NoResearchersError();
  }

  const sources = dedupeAndNumber(compressed);
  const state: RunState = {
    question,
    brief,
    plan: { subtopics },
    researchers: compressed,
    assessment,
    sources,
  };

  const report = await runWriterOnly({ state, model, renderer, onChunk });
  return { state, report };
}

export async function runWriterOnly({
  state,
  model,
  renderer,
  onChunk,
}: {
  state: RunState;
  model: string;
  renderer?: ProgressRenderer;
  onChunk?: (chunk: string) => void;
}): Promise<string> {
  const sourcesBlock = formatSourcesBlock(state.sources);

  const tryWriter = async (
    researchers: typeof state.researchers,
  ): Promise<string> => {
    const findingsBlock = researchers
      .map((c) => c.findings)
      .join("\n\n---\n\n");
    const result = streamText({
      model,
      system: WRITER_PROMPT,
      prompt: `Brief:\n${state.brief}\n\nAvailable sources:\n${sourcesBlock}\n\nResearcher findings:\n${findingsBlock}`,
    });
    let buf = "";
    for await (const chunk of result.textStream) {
      buf += chunk;
      onChunk?.(chunk);
    }
    return buf;
  };

  renderer?.emit({ kind: "phaseStart", phase: "Writer" });
  let report: string;
  try {
    report = await tryWriter(state.researchers);
  } catch (err) {
    if (!isTokenLimitError(err)) throw err;
    renderer?.emit({
      kind: "warning",
      message:
        "writer hit a token limit; retrying once with findings truncated to ~50%",
    });
    const truncated = truncateFindings(state.researchers, 0.5);
    try {
      report = await tryWriter(truncated);
    } catch (retryErr) {
      if (!isTokenLimitError(retryErr)) throw retryErr;
      renderer?.emit({
        kind: "warning",
        message: "writer overflowed twice; shipping shortest-attempt output",
      });
      // The retry failed mid-stream; ship whatever the model produced
      // before the error. We don't have access to a partial buffer here
      // (tryWriter rethrew before returning), so we ship an explicit
      // marker so the report file isn't silently empty.
      report =
        "_(writer overflowed twice; report unavailable — see trace.jsonl if --debug is set)_\n";
    }
  }
  renderer?.emit({ kind: "phaseEnd", phase: "Writer" });

  const validation = validateReport(report, state.sources);
  if (!validation.ok) {
    const parts: string[] = [];
    if (validation.unreferencedSources.length > 0) {
      parts.push(
        `${validation.unreferencedSources.length} unreferenced source(s): ${validation.unreferencedSources.join(", ")}`,
      );
    }
    if (validation.missingNumbers.length > 0) {
      parts.push(
        `${validation.missingNumbers.length} missing number(s): ${validation.missingNumbers.join(", ")}`,
      );
    }
    const message = `citation validation: ${parts.join("; ")}`;
    if (renderer) {
      renderer.emit({ kind: "warning", message });
    } else {
      process.stderr.write(`[warn] ${message}\n`);
    }
  }

  return report;
}

function formatSourcesBlock(sources: NumberedSource[]): string {
  if (sources.length === 0) return "(no sources collected)";
  return sources.map((s) => `[${s.n}] ${s.url} — ${s.title}`).join("\n");
}
