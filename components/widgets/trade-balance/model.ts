/** External balances, expressed as shares of GDP. */
export interface Inputs {
  exports: number;
  imports: number;
  netIncomeAndTransfers: number;
}

export const DEFAULT_INPUTS: Inputs = {
  exports: 11,
  imports: 14,
  netIncomeAndTransfers: 0,
};

export const PRESETS = [
  { name: "Trade gap only", inputs: DEFAULT_INPUTS },
  { name: "Income offsets the gap", inputs: { exports: 11, imports: 14, netIncomeAndTransfers: 4 } },
  { name: "Balanced trade, net payments", inputs: { exports: 20, imports: 20, netIncomeAndTransfers: -2 } },
];

export function compute(inputs: Inputs) {
  const tradeBalance = inputs.exports - inputs.imports;
  const currentAccount = tradeBalance + inputs.netIncomeAndTransfers;

  // In IMF presentation, the financial balance is net acquisition of
  // assets minus net incurrence of liabilities. This example sets the
  // separate capital account and the statistical discrepancy to zero.
  return { tradeBalance, currentAccount, financialAccount: currentAccount };
}

export function formatPct(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(1)}%`;
}
