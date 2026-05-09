import { generateObject, jsonSchema } from "ai";
import type { ModelMessage } from "ai";
import { CLARIFY_PROMPT } from "./prompts.ts";

export type ClarifyOutcome =
  | { kind: "proceed"; messages: ModelMessage[] }
  | { kind: "cancelled" };

export type PromptUser = (clarifyingQuestion: string) => Promise<string | null>;

const clarificationDecisionSchema = jsonSchema<{
  needClarification: boolean;
  question?: string;
}>({
  type: "object",
  properties: {
    needClarification: { type: "boolean" },
    question: { type: "string" },
  },
  required: ["needClarification"],
  additionalProperties: false,
});

export async function runClarification({
  question,
  model,
  noClarify,
  promptUser,
}: {
  question: string;
  model: string;
  noClarify: boolean;
  promptUser: PromptUser;
}): Promise<ClarifyOutcome> {
  const initialMessages: ModelMessage[] = [{ role: "user", content: question }];

  if (noClarify) {
    return { kind: "proceed", messages: initialMessages };
  }

  const decision = await generateObject({
    model,
    system: CLARIFY_PROMPT,
    prompt: question,
    schema: clarificationDecisionSchema,
  });

  if (!decision.object.needClarification || !decision.object.question) {
    return { kind: "proceed", messages: initialMessages };
  }

  const clarifyingQuestion = decision.object.question;
  const answer = await promptUser(clarifyingQuestion);
  if (answer === null) {
    return { kind: "cancelled" };
  }

  // Hard cap of 1 round: even if a hypothetical follow-up call wanted more,
  // we never ask again. The brief generator now sees the full thread.
  return {
    kind: "proceed",
    messages: [
      { role: "user", content: question },
      { role: "assistant", content: clarifyingQuestion },
      { role: "user", content: answer },
    ],
  };
}
