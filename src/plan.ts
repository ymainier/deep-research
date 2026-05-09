export function truncatePlan(subtopics: string[], max: number): string[] {
  return subtopics.slice(0, max);
}
