/**
 * Which points get a label on the x axis: the first, the middle and the last, each at most once.
 * With 1 or 2 points the three picks overlap, so they are de-duplicated (duplicates break React keys).
 */
export function labelIndexes(n: number): number[] {
  if (n <= 0) return [];
  return [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
}
