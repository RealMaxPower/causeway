/** Two fictional distributions of income across equally sized deciles. */
export const DISTRIBUTIONS = [
  {
    id: "lower-half",
    label: "Bottom half gets less",
    deciles: [2, 3, 4, 5, 6, 10, 12, 14, 17, 27],
  },
  {
    id: "top-share",
    label: "Top tenth gets more",
    deciles: [3, 4, 5, 6, 7, 7, 8, 9, 16, 35],
  },
] as const;

export interface LorenzPoint {
  x: number;
  y: number;
}

/** Shares are nonnegative and ordered from the poorest to the richest group. */
export function lorenzPoints(deciles: readonly number[]): LorenzPoint[] {
  const total = deciles.reduce((sum, share) => sum + share, 0);
  if (!Number.isFinite(total) || total <= 0) throw new RangeError("Income shares must have a positive, finite total");

  const points: LorenzPoint[] = [{ x: 0, y: 0 }];
  let cumulative = 0;
  for (const [index, share] of deciles.entries()) {
    cumulative += share;
    points.push({ x: (index + 1) / deciles.length, y: cumulative / total });
  }
  return points;
}

/** The area estimate uses straight lines between the supplied group boundaries. */
export function giniFromDeciles(deciles: readonly number[]): number {
  const points = lorenzPoints(deciles);
  let area = 0;
  for (let index = 1; index < points.length; index++) {
    area += (points[index - 1].y + points[index].y) / (2 * deciles.length);
  }
  return 1 - 2 * area;
}
