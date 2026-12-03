/**
 * Supply and demand, properly (B1).
 *
 * Linear demand and supply. The vertical distance from the clearing price
 * to each curve measures the gain from that unit for the buyer or seller.
 *
 * Demand: P = a − b·Q   (a = highest willingness to pay, b = slope magnitude)
 * Supply: P = c + d·Q   (c = lowest acceptable price, d = slope)
 *
 * Pure compute — no DOM, no I/O.
 */

const A0 = 100; // base demand choke price
const C0 = 20; // base supply intercept (lowest seller cost)

export interface Inputs {
  /** Shifts the demand curve up/down (a). */
  demandShift: number;
  /** Shifts the supply curve up/down — a cost shock (c). */
  supplyShift: number;
  /** Demand slope magnitude b. */
  demandSlope: number;
  /** Supply slope d. */
  supplySlope: number;
}

export const DEFAULT_INPUTS: Inputs = {
  demandShift: 0,
  supplyShift: 0,
  demandSlope: 1,
  supplySlope: 1,
};

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  inputs: Inputs;
}

export const PRESETS: Preset[] = [
  {
    id: "balanced",
    name: "Same slopes",
    blurb: "The curves have equal slopes in magnitude. At the crossing point both sides receive the same surplus in this model.",
    inputs: { demandShift: 0, supplyShift: 0, demandSlope: 1, supplySlope: 1 },
  },
  {
    id: "demand-surge",
    name: "Demand surge",
    blurb: "Buyers are willing to pay more for each unit. Both price and quantity rise, and buyers' gains rise because their willingness to pay rises faster than the price.",
    inputs: { demandShift: 28, supplyShift: 0, demandSlope: 1, supplySlope: 1 },
  },
  {
    id: "shock-inelastic",
    name: "Cost rise · steep demand",
    blurb: "Compare with the same cost rise under flatter demand. A larger share of the cost rise reaches the price, and quantity falls less from its own starting point.",
    inputs: { demandShift: 0, supplyShift: 26, demandSlope: 2.6, supplySlope: 1 },
  },
  {
    id: "shock-elastic",
    name: "Cost rise · flat demand",
    blurb: "With flatter demand, less of the cost rise reaches the price and quantity falls more from its starting point. Both sides lose surplus when costs rise in this model.",
    inputs: { demandShift: 0, supplyShift: 26, demandSlope: 0.4, supplySlope: 1 },
  },
];

export interface Result {
  a: number;
  b: number;
  c: number;
  d: number;
  eqP: number;
  eqQ: number;
  cs: number;
  ps: number;
  total: number;
  /** Chart bounds. */
  qMax: number;
  pMax: number;
}

export function compute(inputs: Inputs): Result {
  const a = A0 + inputs.demandShift;
  const c = C0 + inputs.supplyShift;
  const b = inputs.demandSlope;
  const d = inputs.supplySlope;

  const eqQ = Math.max(0, (a - c) / (b + d));
  const eqP = c + d * eqQ;

  const cs = 0.5 * Math.max(0, a - eqP) * eqQ;
  const ps = 0.5 * Math.max(0, eqP - c) * eqQ;
  const total = cs + ps;

  // Chart bounds: a little headroom past the demand choke price / x-intercept.
  const qMax = Math.max(eqQ * 1.6, a / b) * 1.05;
  const pMax = Math.max(a, eqP) * 1.08;

  return { a, b, c, d, eqP, eqQ, cs, ps, total, qMax, pMax };
}

export function fmt0(n: number): string {
  return n.toFixed(0);
}
