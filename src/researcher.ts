export type BudgetError = { error: "search budget exhausted" };

export function withSearchBudget<Args, Result>(
  execute: (args: Args) => Promise<Result>,
  maxSearches: number,
): (args: Args) => Promise<Result | BudgetError> {
  let count = 0;
  return async (args) => {
    if (count >= maxSearches) {
      return { error: "search budget exhausted" };
    }
    count++;
    return execute(args);
  };
}
