/** Compare nominal household wealth with equal starting cash and housing budgets. */
export interface ScenarioInputs {
  /** Home price in thousands of dollars. */
  price: number;
  /** Share of purchase price paid up front, in percent. */
  dp: number;
  /** Annual fixed mortgage rate at purchase, in percent. */
  mortRate: number;
  /** Annual comparison rate for the remaining mortgage at the selected horizon. */
  mktRate: number;
  rent: number;
  hpiGrow: number;
  rentGrow: number;
  mktRet: number;
  years: number;
  /** Buyer closing costs and annual ownership costs as percentages of purchase price. */
  buyCostPct: number;
  carryCostPct: number;
  /** Selling costs as a percentage of the price at sale. */
  saleCostPct: number;
}

export const DEFAULT_COSTS = { buyCostPct: 2, carryCostPct: 2.6, saleCostPct: 6 };
export const TERM_MONTHS = 30 * 12;

export interface YearPoint {
  y: number;
  ownNet: number;
  rentNet: number;
  homeVal: number;
  loanBal: number;
  ownInvest: number;
  saleCost: number;
}

export interface SimResult {
  path: YearPoint[];
  monthlyPmt: number;
  /** Remaining balance minus the present value of scheduled payments at the comparison rate. */
  mortgagePaymentAdvantage: number;
  remainingMonths: number;
  loanK: number;
  dpK: number;
  buyCost: number;
  annualCarryCost: number;
}

function annuityFactor(monthlyRate: number, months: number): number {
  if (monthlyRate === 0) return months;
  return -Math.expm1(-months * Math.log1p(monthlyRate)) / monthlyRate;
}

export function simulateH3(inputs: ScenarioInputs): SimResult {
  const price = inputs.price * 1000;
  const dpK = price * inputs.dp / 100;
  const loanK = price - dpK;
  const buyCost = price * inputs.buyCostPct / 100;
  const annualCarryCost = price * inputs.carryCostPct / 100;
  const monthlyRate = inputs.mortRate / 1200;
  const monthlyPmt = loanK / annuityFactor(monthlyRate, TERM_MONTHS);
  const investmentFactor = 1 + inputs.mktRet / 100;

  let homeVal = price;
  let monthsLeft = TERM_MONTHS;
  let ownInvest = 0;
  let rentInvest = dpK + buyCost;
  let yearRent = inputs.rent * 12;

  const path: YearPoint[] = [];
  for (let y = 1; y <= inputs.years; y++) {
    const monthsPaid = Math.min(12, monthsLeft);
    monthsLeft -= monthsPaid;
    homeVal *= 1 + inputs.hpiGrow / 100;
    const loanBal = monthlyPmt * annuityFactor(monthlyRate, monthsLeft);
    const flow = yearRent - (monthlyPmt * monthsPaid + annualCarryCost);

    ownInvest = ownInvest * investmentFactor + Math.max(flow, 0);
    rentInvest = rentInvest * investmentFactor + Math.max(-flow, 0);
    yearRent *= 1 + inputs.rentGrow / 100;

    const saleCost = homeVal * inputs.saleCostPct / 100;
    const ownNet = homeVal - loanBal - saleCost + ownInvest;
    path.push({ y, ownNet, rentNet: rentInvest, homeVal, loanBal, ownInvest, saleCost });
  }

  const mortgagePaymentAdvantage = monthlyPmt * (
    annuityFactor(monthlyRate, monthsLeft) - annuityFactor(inputs.mktRate / 1200, monthsLeft)
  );

  return { path, monthlyPmt, mortgagePaymentAdvantage, remainingMonths: monthsLeft, loanK, dpK, buyCost, annualCarryCost };
}

export interface Preset extends ScenarioInputs {
  name: string;
  note: string;
}

const HOUSE = { ...DEFAULT_COSTS, price: 500, dp: 20, rent: 2400, hpiGrow: 3, rentGrow: 3.5, mktRet: 7 };
const LOWER_PRICE = { ...HOUSE, price: 450, rent: 2200, mortRate: 6.5, mktRate: 6.5 };

export const PRESETS: Preset[] = [
  {
    ...HOUSE, name: "Locked in at 3%", mortRate: 3, mktRate: 7, years: 15,
    note: "Compare the remaining payments on a 3% mortgage with a 7% rate for the same remaining term.",
  },
  {
    ...HOUSE, name: "Buying at 7%", mortRate: 7, mktRate: 7, years: 15,
    note: "Compare two borrowing rates with the same home price, rent, and time horizon.",
  },
  {
    ...HOUSE, name: "Higher home price", price: 900, mortRate: 7, mktRate: 7, rent: 3200,
    hpiGrow: 2.5, rentGrow: 4, years: 15,
    note: "Here the purchase price and rent both rise. Check how much cash each path requires.",
  },
  {
    ...LOWER_PRICE, name: "Short stay (4 years)", years: 4,
    note: "Start with a four-year stay. Check how purchase and selling costs change the comparison.",
  },
  {
    ...LOWER_PRICE, name: "Long stay (25 years)", years: 25,
    note: "Keep the same prices and rates as the short stay and extend the horizon.",
  },
];

export function formatMoney(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${n < 0 ? "−" : ""}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${n < 0 ? "−" : ""}$${(abs / 1e3).toFixed(0)}k`;
  return `${n < 0 ? "−" : ""}$${Math.round(abs)}`;
}
