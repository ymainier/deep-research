export type SearchError = { error: string };

export type HarvestedSource = { url: string; title: string };

type RawToolResult = { toolName: string; output: unknown };

export function harvestSources(
  toolResults: readonly RawToolResult[],
  toolName: string = "web_search",
): HarvestedSource[] {
  const harvested: HarvestedSource[] = [];
  const seen = new Set<string>();
  for (const r of toolResults) {
    if (r.toolName !== toolName) continue;
    const results = extractResults(r.output);
    if (results === null) continue;
    for (const hit of results) {
      if (seen.has(hit.url)) continue;
      seen.add(hit.url);
      harvested.push({ url: hit.url, title: hit.title });
    }
  }
  return harvested;
}

function extractResults(
  output: unknown,
): readonly { url: string; title: string }[] | null {
  if (
    typeof output !== "object" ||
    output === null ||
    !("results" in output) ||
    !Array.isArray((output as { results: unknown }).results)
  ) {
    return null;
  }
  return (output as { results: { url: string; title: string }[] }).results;
}

export function createBudgetedSearch<I, O>({
  client,
  maxSearches,
}: {
  client: (input: I) => Promise<O>;
  maxSearches: number;
}): (input: I) => Promise<O | SearchError> {
  let count = 0;
  return async (input) => {
    if (count >= maxSearches) {
      return { error: "search budget exhausted" };
    }
    count++;
    try {
      return await client(input);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { error: `search failed: ${message}` };
    }
  };
}
