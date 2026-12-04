export const HORIZON = 30;

export interface Inputs {
  /** Effective nominal interest rate on outstanding debt (%). */
  r: number;
  /** Nominal GDP growth (%). */
  g: number;
  /** Primary balance (% of GDP). A surplus is positive. */
  pb: number;
  /** Starting gross debt (% of GDP). */
  d0: number;
}

export const DEFAULT_INPUTS: Inputs = { r: 3, g: 4.5, pb: -2, d0: 100 };

export const PRESETS = [
  { id: "moderation", name: "Growth beats rates", inputs: DEFAULT_INPUTS },
  { id: "snowball", name: "Interest beats growth", inputs: { r: 5, g: 2, pb: -2, d0: 100 } },
  { id: "surplus", name: "Primary surplus", inputs: { r: 5, g: 2, pb: 3, d0: 100 } },
  { id: "growth", name: "High nominal growth", inputs: { r: 2, g: 7, pb: -1, d0: 240 } },
];

export function compute(inputs: Inputs) {
  const { r, g, pb, d0 } = inputs;
  const factor = (1 + r / 100) / (1 + g / 100);
  const stabilizingPB = (factor - 1) * d0;
  const atStartingBalance = Math.abs(stabilizingPB - pb) < 1e-8;
  const path = [{ year: 0, debt: d0 }];
  let debt = d0;
  for (let year = 1; year <= HORIZON; year++) {
    debt = Math.max(0, factor * debt - pb);
    path.push({ year, debt });
  }

  let steadyState = null;
  if (factor < 1) {
    steadyState = Math.max(0, -pb / (1 - factor));
  } else if (atStartingBalance) {
    steadyState = d0;
  } else if (pb > stabilizingPB) {
    // With a falling path and factor >= 1, the model eventually reaches its zero floor.
    steadyState = 0;
  }

  return { path, final: debt, steadyState, stabilizingPB, firstYearChange: path[1].debt - d0 };
}

export function formatPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

export function formatPrimaryBalance(value: number) {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0.0% (balanced)";
  return `${formatPercent(Math.abs(rounded))} ${rounded > 0 ? "surplus" : "deficit"}`;
}
