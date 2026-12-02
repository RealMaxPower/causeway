/**
 * The dollar-smile model. Pure function — no DOM, no state, no globals.
 *
 * Two inputs:
 *   growth: US growth differential vs world, percentage points (-3..+3)
 *   risk:   Global risk-off intensity, 0..10
 *
 * The result is an illustrative pressure score. The weights and preset
 * inputs are assumptions for exploring two channels of dollar demand.
 */

export function smileFor(growth: number, risk: number): number {
  const growthEffect = growth * 4;
  const riskEffect = Math.pow(risk, 1.4) * 1.5;
  const calmAdjustment = 3 * Math.max(0, 1 - Math.abs(growth)) * Math.max(0, 1 - risk / 3);
  return 95 + growthEffect + riskEffect - calmAdjustment;
}

/** Scenario inputs inspired by historical episodes. */
export interface RegimePreset {
  name: string;
  growth: number;
  risk: number;
  label: string;
}

export const REGIME_PRESETS: RegimePreset[] = [
  {
    name: "1995–2001 · Strong dollar era",
    growth: 2.5,
    risk: 1,
    label: "This scenario emphasizes relative U.S. growth during the late-1990s tech expansion.",
  },
  {
    name: "2003–2007 · Calmer markets",
    growth: -0.5,
    risk: 2,
    label: "Assume modest differences in growth and relatively calm funding markets.",
  },
  {
    name: "2008 Q4 · Dollar funding stress",
    growth: -1,
    risk: 9,
    label:
      "During the crisis, some banks outside the United States struggled to replace funding due in dollars.",
  },
  {
    name: "2014–2016 · Diverging policy",
    growth: 1.5,
    risk: 4,
    label: "This scenario assumes a U.S. growth lead and some stress in other markets.",
  },
  {
    name: "2020 Q1 · COVID spike",
    growth: -2,
    risk: 10,
    label:
      "Pandemic-era stress in dollar funding markets prompted an expansion of central-bank swap arrangements.",
  },
  {
    name: "2022–2023 · Rate tightening",
    growth: 1.8,
    risk: 6,
    label:
      "This scenario combines a U.S. growth lead with elevated global stress during a period of rate increases.",
  },
];

export function regimeName(growth: number, risk: number): string {
  if (risk > 5 && growth > 1) return "Both channels";
  if (risk > 6) return "High global stress";
  if (growth > 1) return "U.S. growth lead";
  if (growth < -0.5 && risk < 4) return "Weak relative growth";
  return "Mixed pressures";
}

export function regimeCaption(growth: number, risk: number): string {
  if (risk > 6 && growth < 0.5) {
    return "High stress can raise dollar demand when borrowers need funding and investors seek liquid assets.";
  }
  if (risk < 4 && growth > 1) {
    return "Stronger relative U.S. growth can attract investment if expected returns draw buyers to dollar assets.";
  }
  if (risk < 4 && growth < 0.5) {
    return "These settings give relatively little support to dollar demand through either modeled channel.";
  }
  if (risk > 5 && growth > 1) {
    return "Both the growth lead and global stress increase the model's pressure score.";
  }
  return "Change one setting at a time to separate the contributions of relative growth and global stress.";
}
