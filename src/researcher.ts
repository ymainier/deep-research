export type SearchError = { error: string };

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
