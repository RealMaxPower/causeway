import { describe, expect, it } from "vitest";
import { DISTRIBUTIONS, giniFromDeciles, lorenzPoints } from "@/components/widgets/lorenz/model";

describe("lorenz model", () => {
  it("gives a grouped Gini of zero to equal deciles", () => {
    expect(giniFromDeciles(Array(10).fill(10))).toBeCloseTo(0, 10);
  });

  it("gives a grouped Gini of 0.9 when all income goes to the top decile", () => {
    expect(giniFromDeciles([0, 0, 0, 0, 0, 0, 0, 0, 0, 100])).toBeCloseTo(0.9, 10);
  });

  it("normalizes rounded shares to an endpoint of one and preserves the Gini under rescaling", () => {
    const shares = [1, 3, 6];
    const points = lorenzPoints(shares);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[2].y).toBeCloseTo(0.4, 10);
    expect(points.at(-1)).toEqual({ x: 1, y: 1 });
    expect(giniFromDeciles(shares)).toBeCloseTo(giniFromDeciles([10, 30, 60]), 10);
  });

  it("has a crossing pair with the same grouped Gini and different bottom and top shares", () => {
    const [lowerHalf, topShare] = DISTRIBUTIONS;
    const first = lorenzPoints(lowerHalf.deciles);
    const second = lorenzPoints(topShare.deciles);
    expect(first[5].y).toBe(0.20);
    expect(second[5].y).toBe(0.25);
    expect(first[9].y).toBe(0.73);
    expect(second[9].y).toBe(0.65);
    expect(giniFromDeciles(lowerHalf.deciles)).toBeCloseTo(0.398, 10);
    expect(giniFromDeciles(topShare.deciles)).toBeCloseTo(0.398, 10);
  });

  it("uses ten ranked income shares that sum to 100 for each example", () => {
    for (const { deciles } of DISTRIBUTIONS) {
      expect(deciles).toHaveLength(10);
      expect(deciles.reduce((sum, share) => sum + share, 0)).toBe(100);
      expect(deciles).toEqual([...deciles].sort((first, second) => first - second));
    }
  });
});
