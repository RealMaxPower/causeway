import { describe, expect, it } from "vitest";
import { compute, DEFAULT_INPUTS, HORIZON, PRESETS } from "@/components/widgets/debt-dynamics/model";

describe("debt dynamics", () => {
  it("can rise toward the same long-run ratio that a higher starting debt falls toward", () => {
    const lower = compute(DEFAULT_INPUTS);
    const higher = compute({ ...DEFAULT_INPUTS, d0: 260 });
    expect(PRESETS[0].inputs).toEqual(DEFAULT_INPUTS);
    expect(lower.firstYearChange).toBeCloseTo(0.5646, 4);
    expect(lower.final).toBeCloseTo(113.8, 1);
    expect(higher.final).toBeLessThan(260);
    expect(lower.steadyState).toBeCloseTo(139.333, 3);
    expect(higher.steadyState).toBe(lower.steadyState);
  });

  it("can rise with a surplus smaller than the required balance", () => {
    const result = compute({ r: 5, g: 2, pb: 2, d0: 100 });
    expect(result.stabilizingPB).toBeCloseTo(2.9412, 4);
    expect(result.firstYearChange).toBeGreaterThan(0);
    expect(result.final).toBeGreaterThan(100);
    expect(result.steadyState).toBeNull();
  });

  it("holds the initial ratio at the stabilizing primary balance", () => {
    const inputs = { r: 5, g: 2, pb: 0, d0: 100 };
    const { stabilizingPB } = compute(inputs);
    const result = compute({ ...inputs, pb: stabilizingPB });
    expect(result.firstYearChange).toBeCloseTo(0);
    expect(result.final).toBeCloseTo(100);
    expect(result.steadyState).toBe(100);
  });

  it("adds the same primary deficit every year when the rates match", () => {
    const result = compute({ r: 4, g: 4, pb: -1.25, d0: 100 });
    expect(result.path).toHaveLength(HORIZON + 1);
    expect(result.firstYearChange).toBe(1.25);
    expect(result.final).toBe(137.5);
    expect(result.steadyState).toBeNull();
  });

  it("floors gross debt and its long-run level at zero", () => {
    const result = compute({ r: 3, g: 4.5, pb: 6, d0: 20 });
    expect(result.path.every(({ debt }) => debt >= 0)).toBe(true);
    expect(result.final).toBe(0);
    expect(result.steadyState).toBe(0);
  });
});
