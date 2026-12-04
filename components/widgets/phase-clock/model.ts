/**
 * Phase-clock model — the C2 working model.
 *
 * One illustrative cycle with an expansion from the trough to the peak and
 * a shorter contraction. Indicator levels turn at different positions.
 */

export const TAU = Math.PI * 2;
const PEAK = (3 * Math.PI) / 2;

export type IndicatorKind = "leading" | "coincident" | "lagging";

export interface Indicator {
  id: string;
  name: string;
  kind: IndicatorKind;
  /** Positive offsets lead real activity. Negative offsets lag it. */
  phaseShift: number;
  unit: string;
  base: number;
  amp: number;
  /** If true, a high value of the cycle pushes this indicator down. */
  invert?: boolean;
}

export const INDICATORS: Indicator[] = [
  { id: "yieldCurve", name: "10-year minus 2-year yield", kind: "leading", phaseShift: 0.55 * Math.PI, unit: "bp", base: 80, amp: 130 },
  { id: "buildPerms", name: "Building permits", kind: "leading", phaseShift: Math.PI / 6, unit: "index", base: 100, amp: 18 },
  { id: "creditSpd", name: "High-yield credit spread", kind: "leading", phaseShift: 0.2 * Math.PI, unit: "bp", base: 480, amp: 350, invert: true },

  { id: "ip", name: "Industrial production", kind: "coincident", phaseShift: 0, unit: "index", base: 100, amp: 5.5 },
  { id: "retail", name: "Inflation-adjusted retail sales", kind: "coincident", phaseShift: 0, unit: "index", base: 100, amp: 4.5 },

  { id: "unemp", name: "Unemployment rate", kind: "lagging", phaseShift: -Math.PI / 6, unit: "%", base: 5, amp: 2.5, invert: true },
  { id: "coreInf", name: "Inflation excluding food and energy", kind: "lagging", phaseShift: -0.2 * Math.PI, unit: "%", base: 2.5, amp: 1.8 },
  { id: "wage", name: "Annual wage growth", kind: "lagging", phaseShift: -0.15 * Math.PI, unit: "%", base: 3.5, amp: 1.5 },
];

export interface Phase {
  id: 1 | 2 | 3 | 4;
  name: string;
  range: [number, number];
  color: string;
  desc: string;
}

export const PHASES: Phase[] = [
  {
    id: 1,
    name: "Early expansion",
    range: [0, Math.PI / 2],
    color: "oklch(0.62 0.13 145)",
    desc: "Production starts to rise. Unemployment stays high and peaks after the trough.",
  },
  {
    id: 2,
    name: "Mid expansion",
    range: [Math.PI / 2, Math.PI],
    color: "oklch(0.65 0.12 95)",
    desc: "Production and sales continue to rise. Unemployment falls in this example.",
  },
  {
    id: 3,
    name: "Late expansion",
    range: [Math.PI, PEAK],
    color: "oklch(0.62 0.13 68)",
    desc: "Building permits peak before production does. The peak ends the expansion.",
  },
  {
    id: 4,
    name: "Contraction",
    range: [PEAK, TAU],
    color: "oklch(0.55 0.13 25)",
    desc: "Production falls. Unemployment rises after its low point. The contraction ends at the trough.",
  },
];

function wrap(theta: number): number {
  return ((theta % TAU) + TAU) % TAU;
}

export function valueAt(ind: Indicator, theta: number): number {
  const position = wrap(theta);
  // Map the expansion and contraction to the rising and falling halves of
  // the same level curve. The displayed quarters are teaching choices.
  const angle = position < PEAK ? (2 / 3) * position : Math.PI + 2 * (position - PEAK);
  const sign = ind.invert ? -1 : 1;
  return ind.base - sign * ind.amp * Math.cos(angle + ind.phaseShift);
}

export function phaseAt(theta: number): Phase {
  const t = wrap(theta);
  if (t < Math.PI / 2) return PHASES[0];
  if (t < Math.PI) return PHASES[1];
  if (t < PEAK) return PHASES[2];
  return PHASES[3];
}

/** Points to compare on the illustrative clock. */
export interface CyclePreset {
  name: string;
  theta: number;
  caption: string;
}

export const CYCLE_PRESETS: CyclePreset[] = [
  { name: "Early recovery", theta: Math.PI / 8, caption: "Activity is rising from its low point and unemployment is still increasing." },
  { name: "Mid expansion", theta: Math.PI * 0.7, caption: "Production and sales are above their trough levels." },
  { name: "After the permits peak", theta: Math.PI * 1.4, caption: "Permits have started falling while production is still rising." },
  { name: "During contraction", theta: Math.PI * 1.8, caption: "Production is falling and unemployment is rising." },
];
