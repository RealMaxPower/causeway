import { describe, expect, it } from "vitest";
import { DEFAULT_INPUTS, PRESETS, compute, formatMoney } from "@/components/widgets/purchase-calc/model";

describe("purchase quote calculations", () => {
  it("calculates negotiated price, cash due and financed balance", () => {
    const result = compute({ ...DEFAULT_INPUTS, listPrice: 40_000, discountPct: 5, incentive: 1_000 });
    expect(result.negotiatedPrice).toBe(37_000);
    expect(result.totalDiscount).toBe(3_000);
    expect(result.cashDue).toBe(5_000);
    expect(result.amountFinanced).toBe(32_000);
  });

  it("reconciles the applied discount when incentives exceed the price", () => {
    const result = compute({ ...DEFAULT_INPUTS, listPrice: 1000, incentive: 1500 });
    expect(result.totalDiscount).toBe(1000);
    expect(result.negotiatedPrice).toBe(0);
    expect(result.cashDue).toBe(0);
    expect(result.amountFinanced).toBe(0);
    expect(result.allInCost).toBe(0);
  });

  it("does not charge a down payment larger than the price", () => {
    const result = compute({ ...DEFAULT_INPUTS, downPayment: 100_000 });
    expect(result.cashDue).toBe(37_300);
    expect(result.amountFinanced).toBe(0);
    expect(result.allInCost).toBe(37_300);
  });

  it("finances principal at a 0% loan rate over a positive term", () => {
    const result = compute({ ...DEFAULT_INPUTS, apr: 0 });
    expect(result.amountFinanced).toBe(32_300);
    expect(result.monthlyPayment).toBeCloseTo(32_300 / 60, 9);
    expect(result.totalInterest).toBe(0);
  });

  it("pays the full price up front on a zero-term quote even if old loan terms are present", () => {
    const result = compute({ ...DEFAULT_INPUTS, termMonths: 0 });
    expect(result.cashDue).toBe(37_300);
    expect(result.amountFinanced).toBe(0);
    expect(result.monthlyPayment).toBe(0);
    expect(result.totalInterest).toBe(0);
  });

  it("matches an independent amortization calculation", () => {
    const result = compute({ listPrice: 30_000, discountPct: 0, incentive: 0, apr: 6, termMonths: 60, downPayment: 0 });
    expect(result.monthlyPayment).toBeCloseTo(579.9840459, 5);
    expect(result.totalInterest).toBeCloseTo(4799.0427549, 5);
    expect(result.allInCost).toBeCloseTo(34799.0427549, 5);
  });

  it("a longer term lowers the payment and raises interest at the same rate", () => {
    const base = compute(DEFAULT_INPUTS);
    const longer = compute({ ...DEFAULT_INPUTS, termMonths: 72 });
    expect(longer.monthlyPayment).toBeLessThan(base.monthlyPayment);
    expect(longer.totalInterest).toBeGreaterThan(base.totalInterest);
  });

  it("preserves the offer inputs and totals in the lesson's worked comparison", () => {
    const rebate = compute(PRESETS.find(({ id }) => id === "balanced")!.inputs);
    const lowRate = compute(PRESETS.find(({ id }) => id === "soft")!.inputs);
    expect(rebate.allInCost).toBeCloseTo(43_283.35349, 4);
    expect(lowRate.allInCost).toBeCloseTo(42_257.25789, 4);
  });

  it("displays whole dollars without abbreviation", () => {
    expect(formatMoney(15000.25)).toBe("$15,000");
    expect(formatMoney(15000.75)).toBe("$15,001");
    expect(formatMoney(120000)).toBe("$120,000");
  });
});
