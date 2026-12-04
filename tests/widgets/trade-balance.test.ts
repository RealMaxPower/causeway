import { describe, expect, it } from "vitest";
import { DEFAULT_INPUTS, PRESETS, compute, formatPct } from "@/components/widgets/trade-balance/model";

describe("trade-balance model", () => {
  it("keeps the trade gap constant while net income and transfers change net borrowing into lending", () => {
    const initial = compute(DEFAULT_INPUTS);
    const withIncome = compute({ ...DEFAULT_INPUTS, netIncomeAndTransfers: 4 });
    expect(initial).toEqual({ tradeBalance: -3, currentAccount: -3, financialAccount: -3 });
    expect(withIncome).toEqual({ tradeBalance: -3, currentAccount: 1, financialAccount: 1 });
  });

  it("allows balanced trade with a current-account deficit", () => {
    expect(compute({ exports: 20, imports: 20, netIncomeAndTransfers: -2 })).toEqual({
      tradeBalance: 0, currentAccount: -2, financialAccount: -2,
    });
  });

  it("matches the financial account to the current account with the capital account and discrepancy set to zero", () => {
    for (const preset of PRESETS) {
      const result = compute(preset.inputs);
      expect(result.financialAccount).toBe(result.currentAccount);
    }
  });

  it("allows a trade deficit alongside a balanced current account", () => {
    expect(compute({ exports: 20, imports: 20.5, netIncomeAndTransfers: 0.5 })).toEqual({
      tradeBalance: -0.5, currentAccount: 0, financialAccount: 0,
    });
  });

  it("formats positive, negative, and zero balances", () => {
    expect(formatPct(3.2)).toBe("+3.2%");
    expect(formatPct(-1.5)).toBe("−1.5%");
    expect(formatPct(0)).toBe("0.0%");
  });
});
