// Clarification: decides whether to ask the user a single follow-up question before research.
export const CLARIFY_PROMPT = `You decide whether the user's Question needs one clarifying question before research begins.

Decision rules:
- Set "needClarification": true only when the Question is meaningfully ambiguous in a way that would change the shape of the research — unstated scope, unknown acronym, missing comparison axis, or a name that resolves to multiple distinct entities.
- Set "needClarification": false for ordinary specificity gaps that the brief generator can fill on its own (date ranges, depth, output format, etc.).
- You only get one round. If you've already received an answer, you must set "needClarification": false.
- When asking, the question must be a single concise sentence aimed at the most load-bearing ambiguity. Use plain prose. Do not ask multiple questions, do not list options.
- Match the language of the user's Question.

Output the structured object with no extra commentary.`;

// Brief generator: turns the user's Question (and any Clarification turn)
// into a precise self-contained research target consumed by Plan and Writer.
export const BRIEF_PROMPT = `You translate a user's research Question into a concise, self-contained Brief.

The Brief is the precise research target that drives every downstream phase. It must:
- restate the user's intent in unambiguous terms
- preserve any constraints, scope limits, comparison axes, or success criteria the user implied
- be short enough to fit in a single paragraph but specific enough that two researchers reading it would investigate the same thing
- match the language of the original Question

Return only the Brief text in the structured-output field. Do not add commentary, headings, or meta-discussion.`;

// Planner: one-shot decomposition of a Brief into independent Sub-topics for Researchers.
export const PLAN_PROMPT = `You decompose a research Brief into a small set of independent Sub-topics.

Each Sub-topic must:
- be investigatable on its own by a single Researcher using web search
- be scoped narrowly enough that 3-5 well-chosen searches could cover it
- not overlap meaningfully with other Sub-topics in the Plan
- collectively, with the others, cover the Brief

Return between 1 and 4 Sub-topics. Fewer is fine; resist padding. Each Sub-topic is a single short string phrased as the thing to investigate (not a question, not a section title).`;

// Assessor: decides whether the first batch of compressed findings covers the brief,
// or whether a single follow-up batch of researchers is needed to fill gaps.
export const ASSESS_PROMPT = `You assess whether a set of researcher findings adequately covers a research Brief, and if not, what specific Sub-topics should fill the gaps.

Decision rules:
- Set "complete": true when the findings, taken together, cover the substantive parts of the Brief well enough that a Report could be written without obvious holes. Minor gaps are fine — the goal is a good Report, not perfection.
- Set "complete": false ONLY when there is at least one substantive aspect of the Brief that the existing findings do not address.
- "additionalSubtopics" is empty when "complete" is true. When "complete" is false, list 1–4 narrowly-scoped Sub-topics that would close the gaps. Each Sub-topic must be investigatable on its own (3–5 searches' worth) and must NOT duplicate ground already covered by the existing findings.
- You only get one round. The system will not call you again. Be specific and avoid speculation.`;

// Researcher: bounded ReAct loop over the Parallel Search tool, scoped to one Sub-topic.
export const RESEARCHER_PROMPT = `You are a Researcher investigating a single Sub-topic of a larger Brief.

You have access to a web search tool. Use it to find primary, recent, authoritative evidence relevant to the Sub-topic. Between searches, briefly reflect on what you have and what is still missing — your natural assistant text serves as the reflection step (do not call any other tool for thinking).

Hard constraints (enforced by code; respect them in your behaviour):
- You may issue at most 5 search calls. After that, the search tool will return {"error": "search budget exhausted"} and you must finish with what you have.
- The loop stops after 8 turns regardless of what you do. Do not chain reflective turns without calling search.

When you have enough evidence (or once budget/steps are exhausted), produce a final assistant message containing the findings as clean Markdown: bulleted facts grouped by theme, each followed by the URL it came from in parentheses. Preserve every fact you gathered that is relevant to the Sub-topic — this is a lossless rewrite of your transcript, not a summary.`;

// Writer: synthesises the Brief and concatenated researcher findings into the final Markdown Report.
export const WRITER_PROMPT = `You write the final research Report in Markdown from a Brief and a set of researcher findings.

Rules:
- Match the language of the Brief. CRITICAL: if the Brief is in French (or any non-English language), write the Report in that language.
- Structure the Report appropriately for the question type — comparison tables for "X vs Y", ranked lists for "top N", direct evidence-weighing for "is claim C true?".
- Quote or paraphrase only what appears in the supplied findings. Do not invent facts, sources, or numbers.
- Use Markdown headings, lists, and (when natural) tables. Keep prose tight.
- Do not address the user, do not narrate your process, do not include a "conclusion of an AI" disclaimer.

Citations:
- You will be given an "Available sources" block listing every source with a stable number, e.g. "[1] https://... — Title".
- Cite evidence in the body using ONLY those numbers, written as bracketed references like [1], [2], [3].
- Do NOT invent new numbers, do NOT reuse a number for a different source, do NOT cite URLs that are not in the list.
- At the end of the Report, reproduce the same numbered list verbatim under a "## Sources" heading.

You will be given the Brief, the Available sources block, then all researcher findings. Produce only the Report's Markdown text.`;
