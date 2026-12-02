/**
 * Inflation impact tracker (A5).
 *
 * Given an amount, a horizon, and an assumed annual change in prices,
 * compute purchasing power year by year. Category examples use separate
 * illustrative rates so learners can compare spending patterns.
 */

export interface Regime {
  name: string;
  rate: number;        // assumed annual %
  label: string;       // short scenario description
  note: string;        // one-line explanation
}

export const REGIMES: Regime[] = [
  { name: "Fed target", rate: 2, label: "policy benchmark", note: "The Fed defines its longer-run goal using overall PCE inflation. This scenario holds prices rising at 2% a year." },
  { name: "Steady prices", rate: 0, label: "example", note: "With unchanged prices, the same amount buys the same basket." },
  { name: "Falling prices", rate: -2, label: "example", note: "The basket costs less each year. The model holds income, interest, and debt payments outside the calculation." },
  { name: "Rapid inflation", rate: 8, label: "example", note: "Compare the cost of the basket with the 2% scenario at the same horizon." },
  { name: "Very high inflation", rate: 211, label: "stress example", note: "This constant-rate scenario illustrates fast erosion of cash purchasing power." },
  { name: "Extreme inflation", rate: 5000, label: "stress example", note: "Use a short horizon to explore the mechanics under an extreme assumed rate." },
];

export interface BasketComponent {
  name: string;
  /** Assumed annual category price change, in percent. */
  realRate: number;
  /** Color tone for the visualisation. */
  tone: "red" | "blue" | "green" | "gold";
}

/** Illustrative category rates compared against an overall basket. */
export const BASKETS: BasketComponent[] = [
  { name: "Overall basket",     realRate: 2.5, tone: "gold"  },
  { name: "Rent of primary residence", realRate: 3.4, tone: "red"   },
  { name: "Medical care",       realRate: 3.5, tone: "red"   },
  { name: "College tuition",    realRate: 5.7, tone: "red"   },
  { name: "Food at home",       realRate: 2.8, tone: "gold"  },
  { name: "Apparel",            realRate: 0.3, tone: "blue"  },
  { name: "TVs & electronics",  realRate: -7.5, tone: "green" },
  { name: "Toys",               realRate: -4.2, tone: "green" },
];

/** Future nominal cost of `amount` after `years` at `ratePct` inflation. */
export function futureCost(amount: number, ratePct: number, years: number): number {
  return amount * Math.pow(1 + ratePct / 100, years);
}

/** Real purchasing power of `amount` after `years` at `ratePct` inflation. */
export function realPower(amount: number, ratePct: number, years: number): number {
  return amount / Math.pow(1 + ratePct / 100, years);
}

/** Number of years for purchasing power to halve at `ratePct`. */
export function halfLifeYears(ratePct: number): number {
  if (ratePct <= 0) return Infinity;
  return Math.log(2) / Math.log(1 + ratePct / 100);
}

export interface YearPoint {
  year: number;
  nominalNeeded: number;
  realValue: number;
}

export function pathFor(
  amount: number,
  ratePct: number,
  horizonYears: number,
): YearPoint[] {
  const out: YearPoint[] = [];
  for (let y = 0; y <= horizonYears; y++) {
    out.push({
      year: y,
      nominalNeeded: futureCost(amount, ratePct, y),
      realValue: realPower(amount, ratePct, y),
    });
  }
  return out;
}

export function formatMoney(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${n < 0 ? "−" : ""}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1_000_000)     return `${n < 0 ? "−" : ""}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 10_000)        return `${n < 0 ? "−" : ""}$${(abs / 1e3).toFixed(0)}k`;
  if (abs >= 1_000)         return `${n < 0 ? "−" : ""}$${(abs / 1e3).toFixed(1)}k`;
  return `${n < 0 ? "−" : ""}$${Math.round(abs)}`;
}
