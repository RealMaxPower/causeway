import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryTutorBudget, type TutorBudget } from "@/lib/tutor/budget";

async function reserve(budget: TutorBudget, estimate: number, cap: number) {
  const result = await budget.reserve(estimate, cap);
  if (!result.allowed) throw new Error("Expected the reservation to fit.");
  return result.reservation;
}

describe("local tutor budget", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T23:59:59Z"));
  });

  afterEach(() => vi.useRealTimers());

  it("includes outstanding reservations during concurrent admission", async () => {
    const budget = createMemoryTutorBudget();
    const results = await Promise.all(Array.from({ length: 8 }, () => budget.reserve(60, 100)));
    expect(results.filter((result) => result.allowed)).toHaveLength(1);
    expect(await budget.reserve(41, 100)).toEqual({
      allowed: false,
      resetAt: Date.parse("2026-01-02T00:00:00Z"),
    });
  });

  it("replaces a reservation with the actual charge exactly once", async () => {
    const budget = createMemoryTutorBudget();
    const hold = await reserve(budget, 60, 100);
    expect(await budget.settle(hold, 20)).toBe(true);
    expect(await budget.settle(hold, 0)).toBe(false);
    await reserve(budget, 80, 100);
    expect((await budget.reserve(1, 100)).allowed).toBe(false);
  });

  it("keeps late settlements in their admission day and expires old reservations", async () => {
    const budget = createMemoryTutorBudget();
    const late = await reserve(budget, 60, 100);
    const abandoned = await reserve(budget, 40, 100);

    vi.setSystemTime(new Date("2026-01-02T00:00:01Z"));
    await reserve(budget, 100, 100);
    expect(await budget.settle(late, 0)).toBe(true);
    expect((await budget.reserve(1, 100)).allowed).toBe(false);

    vi.setSystemTime(new Date("2026-01-02T00:05:00Z"));
    expect(await budget.settle(abandoned, 0)).toBe(false);
  });
});
