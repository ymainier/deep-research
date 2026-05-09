import { gateway } from "@ai-sdk/gateway";
import { generateObject, generateText, jsonSchema, stepCountIs } from "ai";
import { truncatePlan } from "./plan.ts";
import {
  BRIEF_PROMPT,
  PLAN_PROMPT,
  RESEARCHER_PROMPT,
  WRITER_PROMPT,
} from "./prompts.ts";

export const MAX_RESEARCHER_STEPS = 8;
export const MAX_SEARCHES_PER_RESEARCHER = 5;
export const MAX_CONCURRENT_RESEARCHERS = 4;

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

export async function runResearch({
  question,
  model,
}: {
  question: string;
  model: string;
}): Promise<string> {
  const briefResult = await generateObject({
    model,
    system: BRIEF_PROMPT,
    prompt: question,
    schema: briefSchema,
  });
  const brief = briefResult.object.brief;

  const planResult = await generateObject({
    model,
    system: PLAN_PROMPT,
    prompt: brief,
    schema: planSchema,
  });
  const subtopics = truncatePlan(
    planResult.object.subtopics,
    MAX_CONCURRENT_RESEARCHERS,
  );

  const findings: string[] = [];
  for (const subtopic of subtopics) {
    const tools = {
      web_search: gateway.tools.parallelSearch({ mode: "agentic" }),
    };
    const result = await generateText({
      model,
      system: RESEARCHER_PROMPT,
      prompt: `Brief:\n${brief}\n\nSub-topic to investigate:\n${subtopic}`,
      tools,
      stopWhen: stepCountIs(MAX_RESEARCHER_STEPS),
      // Code-enforced search budget: once the model has issued
      // MAX_SEARCHES_PER_RESEARCHER calls, deactivate the tool so further
      // calls are impossible. The proper "{ error: 'search budget exhausted' }"
      // tool-result wrapper lands in issue #05 (Search-tool wrapper hardening).
      prepareStep: ({ steps }) => {
        const used = steps.reduce(
          (n, s) =>
            n + s.toolCalls.filter((c) => c.toolName === "web_search").length,
          0,
        );
        if (used >= MAX_SEARCHES_PER_RESEARCHER) {
          return { activeTools: [] };
        }
        return {};
      },
    });
    findings.push(`## ${subtopic}\n\n${result.text}`);
  }

  const writerResult = await generateText({
    model,
    system: WRITER_PROMPT,
    prompt: `Brief:\n${brief}\n\nResearcher findings:\n${findings.join("\n\n---\n\n")}`,
  });

  return writerResult.text;
}
