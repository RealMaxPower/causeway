/**
 * Sudden-stop simulator (D4).
 *
 * The same hypothetical sentiment path drives net funding flows under either
 * policy. Currency defense uses reserves and raises the policy rate during
 * large outflows. Flows and reserves are in model units.
 */

export interface Preset {
  name: string;
  sentimentPath: number[];
  label: string;
}

export const STARTING_RATE = 3;

export const PRESETS: Preset[] = [
  {
    name: "Sharp reversal",
    sentimentPath: [82, 82, 80, 78, 72, 52, 34, 22, 22, 26, 33, 42],
    label: "Funding switches from net inflow to net outflow in a few steps.",
  },
  {
    name: "Gradual withdrawal",
    sentimentPath: [80, 76, 72, 68, 64, 60, 56, 52, 48, 44, 40, 36],
    label: "Funding declines over several periods before turning negative.",
  },
  {
    name: "Steady inflows",
    sentimentPath: Array(12).fill(80),
    label: "Funding continues at the same pace throughout the run.",
  },
];

export interface Period {
  t: number;
  sent: number;
  flow: number;
  capital: number;
  reserves: number;
  fx: number;
  gdp: number;
  rate: number;
}

export function simulate(
  sentimentPath: number[],
  defend: boolean,
  cbRate: number,
): Period[] {
  const series: Period[] = [];
  let capital = 100;
  let reserves = 30;
  let fx = 1.0;
  let gdp = 100;
  let rate = cbRate;

  for (let t = 0; t < sentimentPath.length; t++) {
    const sent = sentimentPath[t];
    let flow = (sent - 50) * 0.6;
    if (sent < 45) flow -= (45 - sent) * 1.2; // panic acceleration

    let fxPressure = flow / 100;
    if (defend && fxPressure < 0) {
      const interv = Math.min(reserves * 0.15, -fxPressure * 50);
      reserves -= interv;
      fxPressure += interv / 50;
    }

    capital = Math.max(0, capital + flow);
    fx = Math.max(0.25, fx + fxPressure * 0.4);

    if (defend && flow < -5) rate = Math.min(rate + 2.5, 25);
    else rate = Math.max(rate - 0.3, cbRate);

    const flowImpact = flow * 0.06;
    const rateImpact = -(rate - cbRate) * 0.2;
    const fxImpact = fx < 0.7 ? -2.5 : 0;
    gdp = Math.max(80, gdp + flowImpact + rateImpact + fxImpact);

    series.push({ t, sent, flow, capital, reserves, fx, gdp, rate });
  }

  return series;
}
