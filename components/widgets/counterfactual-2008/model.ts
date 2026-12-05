/**
 * Counterfactual-2008 model.
 *
 * Pure compute. Given a deviation path (one value per quarter, in
 * percentage points relative to the Fed's actual rate), produce the
 * counterfactual unemployment, CPI, and growth paths via a simple
 * convolution against the C5 rate-transmission kernel.
 *
 * For each output channel we treat the user's deviation as a piecewise-
 * constant rate-path. The response at time t is the sum of step-change
 * contributions from every past step, weighted by the channel's
 * cumulative impulse-response (a logistic ramp keyed off C5's lag).
 *
 * Pedagogy, not forecast. The methodology drawer in the UI is meant
 * to make that explicit.
 */

import { BASELINE, N_QUARTERS, type QuarterPoint } from "./baseline";
import { CHANNELS } from "@/components/widgets/rate-transmission/model";

/** Map of channel id to its C5 entry, narrowed for our three outputs. */
const C5 = {
  unemp: CHANNELS.find((c) => c.id === "unemp")!,
  cpi: CHANNELS.find((c) => c.id === "cpi")!,
  // Growth doesn't have a direct C5 channel; we approximate it as the
  // negative-correlated short-term cost of tightening. Calibrated to
  // match the rough rule of thumb that +100bp persistent → ~−1pp annualised
  // growth at horizons 6-12 months.
  growth: { id: "growth", label: "Real GDP growth", lag: 8, elast: -1.0 },
};

export interface CounterfactualPoint {
  q: number;
  label: string;
  /** Counterfactual fed funds = baseline + deviation, clamped at 0%. */
  fedFunds: number;
  /** Counterfactual unemployment (%) — baseline + transmission response. */
  unemp: number;
  /** Counterfactual core CPI YoY (%). */
  cpi: number;
  /** Counterfactual real GDP growth (%). */
  growth: number;
  /** Applied deviation from the baseline rate after the zero floor, in percentage points. */
  deviation: number;
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  /** 24 entries: percentage-point deviation per quarter. */
  deviation: number[];
}

/**
 * Pre-canned scenarios. The "actual" preset has zero deviation and
 * recovers the baseline path. The other scenarios vary short rates only.
 */
export const PRESETS: Preset[] = [
  {
    id: "actual",
    name: "What actually happened",
    blurb:
      "The observed rate path and revised historical outcomes, with zero adjustment in each quarter.",
    deviation: Array(N_QUARTERS).fill(0),
  },
  {
    id: "cut-early",
    name: "Ease earlier in 2007",
    blurb:
      "Start with rates 0.75 percentage points below history in 2007Q2, then deepen the difference in the second half of 2007.",
    deviation: Array.from({ length: N_QUARTERS }, (_, q) => [0, -0.75, -1.5, -1.5, -0.5][q] ?? 0),
  },
  {
    id: "cut-deeper",
    name: "Cut more in 2008",
    blurb:
      "Request cuts of two percentage points below history from 2008Q2 through Q4. The zero floor limits how much of each cut can take effect.",
    deviation: BASELINE.map(({ q }) => q >= 5 && q <= 7 ? -2 : 0),
  },
  {
    id: "floor",
    name: "Hold at zero through 2012",
    blurb:
      "Set the effective rate to zero from 2009Q1 to the end of the exercise. The observed rate is already close to zero over these quarters.",
    deviation: BASELINE.map(({ q, fedFunds }) => q >= 8 ? -fedFunds : 0),
  },
  {
    id: "higher-rates",
    name: "Hold rates higher",
    blurb:
      "Keep the effective rate two percentage points above history from 2008Q4 through 2011Q4. The exercise varies the short rate and holds other conditions fixed.",
    deviation: BASELINE.map(({ q }) => q >= 7 && q <= 19 ? 2 : 0),
  },
];

/**
 * Convolve a step-change deviation series against a logistic step-response
 * to get the cumulative output deviation at each quarter.
 */
function stepConvolve(
  deviation: number[],
  elast: number,
  lagMonths: number,
): number[] {
  const lagQ = lagMonths / 3;
  // C5 used k = 0.45 / month; convert to per-quarter.
  const k = 0.45 * 3;
  const n = deviation.length;
  const out = new Array<number>(n).fill(0);
  for (let t = 0; t < n; t++) {
    let acc = 0;
    for (let s = 0; s <= t; s++) {
      const stepChange = s === 0 ? deviation[0] : deviation[s] - deviation[s - 1];
      if (stepChange === 0) continue;
      const tau = t - s;
      const ramp = 1 / (1 + Math.exp(-k * (tau - lagQ)));
      acc += stepChange * ramp;
    }
    out[t] = elast * acc;
  }
  return out;
}

export interface CounterfactualResult {
  baseline: QuarterPoint[];
  counterfactual: CounterfactualPoint[];
  /** Cumulative unemployment-quarters above baseline (negative = improvement). */
  unemploymentGap: number;
  /** Average CPI deviation across the horizon (pp). */
  cpiGap: number;
  /** Cumulative growth gap across the horizon (pp · quarters, positive = better). */
  growthGap: number;
}

export function applyDeviation(deviation: number[]): CounterfactualResult {
  if (deviation.length !== N_QUARTERS) {
    throw new Error(`deviation must have ${N_QUARTERS} quarters`);
  }
  const rates = BASELINE.map((point, t) => Math.max(0, point.fedFunds + deviation[t]));
  const applied = BASELINE.map((point, t) => rates[t] - point.fedFunds);
  const unempResponse = stepConvolve(applied, C5.unemp.elast, C5.unemp.lag);
  const cpiResponse = stepConvolve(applied, C5.cpi.elast, C5.cpi.lag);
  const growthResponse = stepConvolve(applied, C5.growth.elast, C5.growth.lag);

  const counterfactual: CounterfactualPoint[] = BASELINE.map((b, t) => {
    return {
      q: b.q,
      label: b.label,
      fedFunds: rates[t],
      unemp: b.unemp + unempResponse[t],
      cpi: b.cpi + cpiResponse[t],
      growth: b.growth + growthResponse[t],
      deviation: applied[t],
    };
  });

  // Integrated gaps. Sign convention:
  //   unemploymentGap < 0 → counterfactual ran with lower unemployment (good)
  //   cpiGap > 0 → counterfactual ran hotter
  //   growthGap > 0 → counterfactual ran with more growth (good)
  const unemploymentGap = sum(unempResponse);
  const cpiGap = avg(cpiResponse);
  const growthGap = sum(growthResponse);

  return { baseline: BASELINE, counterfactual, unemploymentGap, cpiGap, growthGap };
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
function avg(xs: number[]): number {
  if (xs.length === 0) return 0;
  return sum(xs) / xs.length;
}

export function formatPp(n: number): string {
  if (Math.abs(n) < 0.05) return "0.0";
  return (n < 0 ? "−" : "+") + Math.abs(n).toFixed(1);
}
